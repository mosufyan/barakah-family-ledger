import CommonCrypto
import CryptoKit
import Foundation
import JavaScriptCore

/// The cipher the shared code (officeLock.js) uses to lock and open Excel files on the iPhone:
/// CryptoKit for SHA-512 and HMAC, CommonCrypto for AES-CBC with no padding. Values cross as base64.
enum NativeCipher {
    static func install(in context: JSContext) {
        let cipher = JSValue(newObjectIn: context)!
        let random: @convention(block) (Int) -> String = { count in
            var bytes = [UInt8](repeating: 0, count: max(0, min(count, 1024)))
            guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return "" }
            return Data(bytes).base64EncodedString()
        }
        let sha512: @convention(block) (String) -> String = { Data(SHA512.hash(data: bytes($0))).base64EncodedString() }
        let hmac512: @convention(block) (String, String) -> String = { key, data in
            Data(HMAC<SHA512>.authenticationCode(for: bytes(data), using: SymmetricKey(data: bytes(key)))).base64EncodedString()
        }
        let aes: @convention(block) (String, String, String, Bool) -> String = { key, iv, data, lock in
            cbc(key: bytes(key), iv: bytes(iv), data: bytes(data), lock: lock)?.base64EncodedString() ?? ""
        }
        let spin: @convention(block) (String, String, Int) -> String = { salt, password, count in
            var hash = Data(SHA512.hash(data: bytes(salt) + bytes(password)))
            for round in 0..<max(0, count) {
                var step = withUnsafeBytes(of: UInt32(round).littleEndian) { Data($0) }
                step.append(hash)
                hash = Data(SHA512.hash(data: step))
            }
            return hash.base64EncodedString()
        }
        cipher.setObject(random, forKeyedSubscript: "random" as NSString)
        cipher.setObject(sha512, forKeyedSubscript: "sha512" as NSString)
        cipher.setObject(hmac512, forKeyedSubscript: "hmac512" as NSString)
        cipher.setObject(aes, forKeyedSubscript: "aes" as NSString)
        cipher.setObject(spin, forKeyedSubscript: "spin" as NSString)
        context.setObject(cipher, forKeyedSubscript: "NativeCipher" as NSString)
    }

    private static func bytes(_ base64: String) -> Data { Data(base64Encoded: base64) ?? Data() }

    /// AES-256-CBC on whole blocks, with no padding: the file format pads by itself.
    static func cbc(key: Data, iv: Data, data: Data, lock: Bool) -> Data? {
        guard key.count == kCCKeySizeAES256, iv.count == kCCBlockSizeAES128, data.count % kCCBlockSizeAES128 == 0 else { return nil }
        let size = data.count
        var out = Data(count: size)
        var moved = 0
        let status = out.withUnsafeMutableBytes { outBytes in
            data.withUnsafeBytes { inBytes in
                key.withUnsafeBytes { keyBytes in
                    iv.withUnsafeBytes { ivBytes in
                        CCCrypt(CCOperation(lock ? kCCEncrypt : kCCDecrypt), CCAlgorithm(kCCAlgorithmAES), CCOptions(0),
                                keyBytes.baseAddress, key.count, ivBytes.baseAddress, inBytes.baseAddress, data.count,
                                outBytes.baseAddress, size, &moved)
                    }
                }
            }
        }
        return status == kCCSuccess && moved == data.count ? out : nil
    }
}
