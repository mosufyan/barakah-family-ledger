import CommonCrypto
import CryptoKit
import Foundation

/// Locks a file on this phone before it is shared. The website does exactly the same in
/// src/share/crypto.js: change both together. scripts/test-share.sh checks one against the other.
struct ShareLock {
    static let rounds: UInt32 = 600_000
    private static let version = "barakah-share-v1:"
    private struct About: Codable { let name, type: String }
    struct Broken: Error {}

    let id, token, key, salt, body: String

    init(name: String, type: String, data: Data, password: String) throws {
        let (id, key, salt) = (Self.random(16), Self.random(32), Self.random(16))
        self.id = Self.url(id)
        token = Self.url(Self.random(32))
        self.key = Self.url(key)
        self.salt = Self.url(salt)
        let about = try JSONEncoder().encode(About(name: name, type: type))
        let length = withUnsafeBytes(of: UInt32(about.count).bigEndian) { Data($0) }
        let place = Data((Self.version + self.id).utf8)
        let sealed = try AES.GCM.seal(length + about + data, using: try Self.secret(self.id, key, salt, password), authenticating: place)
        guard let all = sealed.combined else { throw Broken() }
        body = all.base64EncodedString()
    }

    static func open(id: String, key: String, salt: String, body: String, password: String) throws -> (name: String, type: String, data: Data) {
        guard let key = data(key), let salt = data(salt), let body = Data(base64Encoded: body) else { throw Broken() }
        let plain = try AES.GCM.open(AES.GCM.SealedBox(combined: body), using: try secret(id, key, salt, password), authenticating: Data((version + id).utf8))
        guard plain.count >= 4 else { throw Broken() }
        let length = plain.prefix(4).reduce(0) { $0 << 8 | Int($1) }
        guard plain.count >= 4 + length else { throw Broken() }
        let about = try JSONDecoder().decode(About.self, from: Data(plain.dropFirst(4).prefix(length)))
        return (about.name, about.type, Data(plain.dropFirst(4 + length)))
    }

    func link(_ origin: String) -> String { "\(origin)/#share=\(id).\(token).\(key)" }

    private static func secret(_ id: String, _ key: Data, _ salt: Data, _ password: String) throws -> SymmetricKey {
        var material = key
        if !password.isEmpty { material += try stretched(password, salt) }
        return HKDF<SHA256>.deriveKey(inputKeyMaterial: SymmetricKey(data: material), salt: salt, info: Data((version + id).utf8), outputByteCount: 32)
    }

    /// Makes each guess at a password slow.
    fileprivate static func stretched(_ password: String, _ salt: Data) throws -> Data {
        let words = Array(password.precomposedStringWithCompatibilityMapping.utf8)
        var made = [UInt8](repeating: 0, count: 32)
        let status = words.withUnsafeBufferPointer { words in
            words.withMemoryRebound(to: CChar.self) {
                CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), $0.baseAddress, $0.count, Array(salt), salt.count, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), rounds, &made, made.count)
            }
        }
        guard status == kCCSuccess else { throw Broken() }
        return Data(made)
    }

    fileprivate static func random(_ count: Int) -> Data { SymmetricKey(size: .init(bitCount: count * 8)).withUnsafeBytes { Data($0) } }
    private static func url(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
    private static func data(_ url: String) -> Data? {
        let text = url.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        return Data(base64Encoded: text + String(repeating: "=", count: (4 - text.count % 4) % 4))
    }
}

/// A backup only its password opens. The website does exactly the same in src/backupLock.js: change both together.
struct BackupLock: Codable {
    static let shortest = 10
    private static let name = "barakah-backup-v1"
    let format, salt, data: String

    /// - Parameter content: JSON with the `ledger` and this member's own `daily`.
    init(_ content: Data, password: String) throws {
        let salt = ShareLock.random(16)
        let sealed = try AES.GCM.seal(content, using: SymmetricKey(data: try ShareLock.stretched(password, salt)), authenticating: Data(Self.name.utf8))
        guard let all = sealed.combined else { throw ShareLock.Broken() }
        (format, self.salt, data) = (Self.name, salt.base64EncodedString(), all.base64EncodedString())
    }

    /// Nil when the file is something else, such as a backup from before passwords.
    init?(file: Data) {
        guard let read = try? JSONDecoder().decode(Self.self, from: file), read.format == Self.name else { return nil }
        self = read
    }

    func open(password: String) throws -> Data {
        guard let salt = Data(base64Encoded: salt), let data = Data(base64Encoded: data) else { throw ShareLock.Broken() }
        return try AES.GCM.open(AES.GCM.SealedBox(combined: data), using: SymmetricKey(data: try ShareLock.stretched(password, salt)), authenticating: Data(Self.name.utf8))
    }
}
