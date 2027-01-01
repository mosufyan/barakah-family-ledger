import Foundation
import WebKit

/// The household server. The website's sign-in cookie is the only credential;
/// it stays in the web view's store and is never copied to disk by the app.
enum Server {
    static let base: URL = {
        #if DEBUG
        // Simulator tests point at a local server with a made-up household.
        if let text = UserDefaults.standard.string(forKey: "TestServer"), let url = URL(string: text),
           url.host == "127.0.0.1" || url.host == "localhost" || url.host?.hasSuffix(".localhost") == true {
            return url
        }
        #endif
        return URL(string: "https://barakah.mohammedsufyan.com/")!
    }()

    static let origin: String = {
        let port = base.port.map { ":\($0)" } ?? ""
        return "\(base.scheme!)://\(base.host!)\(port)"
    }()

    static func isOurs(_ url: URL?) -> Bool {
        url?.host == base.host && url?.scheme == base.scheme && url?.port == base.port
    }

    struct Failure: LocalizedError {
        let status: Int
        let message: String
        let body: Data
        var errorDescription: String? { message }
        var code: String? { (try? JSONSerialization.jsonObject(with: body) as? [String: Any])?["code"] as? String }
    }

    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieAcceptPolicy = .never
        config.timeoutIntervalForRequest = 20
        return URLSession(configuration: config, delegate: NoRedirects(), delegateQueue: nil)
    }()

    @MainActor
    static func call(
        _ path: String, method: String = "GET", query: [String: String] = [:], json: String? = nil,
        upload: (data: Data, type: String)? = nil, timeout: TimeInterval = 20
    ) async throws -> Data {
        var url = base.appendingPathComponent(path)
        if !query.isEmpty { url.append(queryItems: query.map { URLQueryItem(name: $0.key, value: $0.value) }) }
        var request = URLRequest(url: url)
        request.timeoutInterval = timeout
        request.httpMethod = method
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(origin, forHTTPHeaderField: "Origin")
        let own: [HTTPCookie]
        // To every caller but the start-up, a sign-in that cannot be read yet is a call that got no answer.
        do { own = try await Cookies.read() } catch is Cookies.NotReady { throw URLError(.timedOut) }
        let cookies = AppOwnerRules.cookies(own + Cookies.console(), for: path)
        if !cookies.isEmpty {
            request.setValue(cookies.map { "\($0.name)=\($0.value)" }.joined(separator: "; "), forHTTPHeaderField: "Cookie")
        }
        if let json {
            request.httpBody = Data(json.utf8)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        if let upload {
            request.httpBody = upload.data
            request.setValue(upload.type, forHTTPHeaderField: "Content-Type")
        }
        let (data, response) = try await session.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        // A new password or authenticator renews this phone's sign-in.
        if let http = response as? HTTPURLResponse, isOurs(http.url) {
            let fresh = HTTPCookie.cookies(withResponseHeaderFields: http.allHeaderFields as? [String: String] ?? [:], for: base)
            if !fresh.isEmpty { Cookies.keep(fresh) }
        }
        guard (200..<300).contains(status) else {
            // Another device may have ended this sign-in. A wrong password gives the
            // same answer, so the store asks the server before it clears anything.
            if status == 401, !path.hasPrefix("api/console/"), !["api/auth/me", "api/ledger", "api/auth/login", "api/auth/mfa/verify", "api/auth/passkeys/sign-in"].contains(path) { Task { await LedgerStore.shared.refresh() } }
            let message = (try? JSONDecoder().decode(ErrorBody.self, from: data))?.error
            // Paused while open: the store finds out why and shows it.
            if status == 423, !["api/auth/me", "api/ledger"].contains(path) { Task { await LedgerStore.shared.refresh() } }
            throw Failure(status: status, message: message ?? "The server could not do that. Try again.", body: data)
        }
        return data
    }

    /// The sign-in, from the web view's store. iOS runs that store in a separate
    /// process, which is slow to wake and may never answer. So it is asked once and
    /// remembered, in memory only, and again only after a web page may have changed it.
    @MainActor
    enum Cookies {
        private static var known: [HTTPCookie]?
        private static var store: WKHTTPCookieStore { WKWebsiteDataStore.default().httpCookieStore }

        private static var old = true
        /// Goes up with every change, so an answer that took too long is not used.
        private static var version = 0

        /// The store was asked and did not answer in time. Until it does, calls go on with the copy
        /// in memory: without this every call waited ten seconds for a store that stays silent.
        private static var unanswered: Task<Void, Never>?

        private static func take(_ all: [HTTPCookie]) {
            known = all.filter { $0.domain.trimmingCharacters(in: ["."]) == base.host && !AppOwnerRules.isConsole($0) }
            old = false
        }

        /// The one question the store is being asked, with the version it was asked at. A second
        /// caller waits for the same answer: asking again only made each try wait its full time anew.
        private static var asking: (version: Int, answer: Task<[HTTPCookie], Never>)?

        /// The store has not answered yet, and there is no copy in memory to go on with.
        /// It is not a lost connection: the app keeps its opening page and asks again.
        struct NotReady: Error {}

        static func read() async throws -> [HTTPCookie] {
            if old || known == nil, unanswered == nil || known == nil {
                await stored()
                let asked = version
                let question: Task<[HTTPCookie], Never>
                if let asking, asking.version == asked { question = asking.answer } else {
                    question = Task { @MainActor in
                        #if DEBUG
                        // A test can make the store as slow as iOS sometimes is right after the app starts.
                        let slow = UserDefaults.standard.double(forKey: "TestCookieDelay")
                        if slow > 0 { try? await Task.sleep(for: .seconds(slow)) }
                        #endif
                        return await store.allCookies()
                    }
                    asking = (asked, question)
                }
                // With a copy in memory a slow store is not worth waiting for. Without one, at a cold
                // start, there is nothing else to go on, so it is given longer before anyone is told.
                if let all = await answer(within: known == nil ? 12 : 5, { await question.value }) {
                    if asked == version { take(all) }
                    if asking?.version == asked { asking = nil }
                } else if unanswered == nil {
                    // The answer is still used when it comes, unless the sign-in changed meanwhile.
                    unanswered = Task { @MainActor in
                        let all = await question.value
                        if asked == version { take(all) }
                        if asking?.version == asked { asking = nil }
                        unanswered = nil
                    }
                }
            }
            // Going on without it would look like being signed out.
            guard let known else { throw NotReady() }
            return known.filter { ($0.expiresDate ?? .distantFuture) > .now }
        }

        /// A web page finished or sent something, so it may have signed in or out.
        static func changed() {
            version += 1
            old = true
        }

        /// The Admin console's sign-in, in memory only: it never reaches the web pages or the disk.
        private static var consoleCookie: HTTPCookie?

        static func console() -> [HTTPCookie] {
            guard let consoleCookie, !consoleCookie.value.isEmpty, (consoleCookie.expiresDate ?? .distantFuture) > .now else { return [] }
            return [consoleCookie]
        }

        static func forgetConsole() { consoleCookie = nil }

        /// The console's sign-in stays in memory. Everything else is stored, the console's mark for a
        /// known phone included: it must outlast a console sign-out and a restart of the app.
        static func keep(_ all: [HTTPCookie]) {
            if let app = all.last(where: AppOwnerRules.isConsole) { consoleCookie = app.value.isEmpty ? nil : app }
            let fresh = all.filter { !AppOwnerRules.isConsole($0) }
            if fresh.isEmpty { return }
            version += 1
            let names = Set(fresh.map(\.name))
            known = (known ?? []).filter { !names.contains($0.name) } + fresh
            queue { for cookie in fresh { await store.setCookie(cookie) } }
        }

        /// Signing out takes everything the website kept, the sign-in first of all. Only the server's
        /// marks for a phone it has seen before (the household's and the console's) are put back: they sign nobody in.
        static func forget() {
            version += 1
            let had = AppOwnerRules.keptAtSignOut(known ?? [])
            known = had
            consoleCookie = nil
            old = false
            queue {
                let host = base.host
                let stored = AppOwnerRules.keptAtSignOut(await answer(within: 5) { await store.allCookies() } ?? [])
                    .filter { $0.domain.trimmingCharacters(in: ["."]) == host }
                let data = WKWebsiteDataStore.default(), all = WKWebsiteDataStore.allWebsiteDataTypes()
                await data.removeData(ofTypes: all, for: await data.dataRecords(ofTypes: all))
                let keep = stored.isEmpty ? had : stored
                for cookie in keep where (cookie.expiresDate ?? .distantFuture) > .now { await store.setCookie(cookie) }
                if !keep.isEmpty {
                    let names = Set(keep.map(\.name))
                    known = (known ?? []).filter { !names.contains($0.name) } + keep
                }
                offBackups()
            }
        }

        /// The sign-in stays on this phone: what the website keeps is left out of iCloud and computer backups.
        static func offBackups() {
            for name in ["Cookies", "WebKit"] {
                guard var place = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask).first?.appendingPathComponent(name, isDirectory: true) else { continue }
                var values = URLResourceValues()
                values.isExcludedFromBackup = true
                try? place.setResourceValues(values)
            }
        }

        /// iOS can take seconds to write to its store, and the app itself has no use for
        /// that copy until it starts again. So writes go one after another, and nobody
        /// waits: or a sign-out's clean-up could take the next sign-in with it.
        private static var writes: Task<Void, Never>?
        private static var written = 0
        private static func queue(_ write: @escaping @MainActor () async -> Void) {
            let before = writes
            written += 1
            let mine = written
            writes = Task {
                await before?.value
                await write()
                // Nothing came after it, so nobody has anything left to wait for.
                if written == mine { writes = nil }
            }
        }

        /// Web pages use the stored copy, so they load once it is up to date.
        static func stored() async {
            guard let writes else { return }
            _ = await answer(within: 5) { await writes.value }
        }
    }

    /// Nothing, if the work takes longer. The work itself goes on.
    @MainActor
    static func answer<T>(within seconds: Double, _ work: @escaping @MainActor () async -> T) async -> T? {
        await withCheckedContinuation { (done: CheckedContinuation<T?, Never>) in
            var waiting = true
            func finish(_ value: T?) {
                guard waiting else { return }
                waiting = false
                done.resume(returning: value)
            }
            Task { @MainActor in finish(await work()) }
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(seconds))
                finish(nil)
            }
        }
    }

    /// Sends values and reads the answer.
    @MainActor
    static func post<T: Decodable>(_ path: String, _ body: [String: Any], timeout: TimeInterval = 20) async throws -> T {
        let json = String(decoding: try SafeJSON.data(body), as: UTF8.self)
        return try JSONDecoder().decode(T.self, from: try await call(path, method: "POST", json: json, timeout: timeout))
    }

    struct Done: Decodable {}

    /// The household's own server never redirects these calls. Following one could
    /// hand the sign-in cookie to another address.
    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest) async -> URLRequest? { nil }
    }

    private struct ErrorBody: Decodable { let error: String }
}

/// Writes JSON without ever closing the app. Foundation's own call stops the app on a value JSON can't hold
/// (an empty reply's null, a number that isn't one); this checks first and throws an ordinary error instead.
enum SafeJSON {
    struct Invalid: LocalizedError { var errorDescription: String? { "Something here could not be read. Pull down to load it again." } }
    static func data(_ object: Any, options: JSONSerialization.WritingOptions = []) throws -> Data {
        guard JSONSerialization.isValidJSONObject(object) else { throw Invalid() }
        return try JSONSerialization.data(withJSONObject: object, options: options)
    }
}
