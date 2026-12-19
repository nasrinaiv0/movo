import java.io.OutputStream;
import java.security.CodeSigner;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.jar.JarFile;

/** Verify the actual AAB against the expected upload certificate from the selected key. */
public final class VerifyPlaySignature {
    public static void main(String[] args) throws Exception {
        if (args.length != 2 || !args[1].matches("(?i)[0-9a-f]{64}")) {
            throw new SecurityException("Expected upload certificate SHA-256 as 64 hex digits");
        }
        var names = new HashSet<String>();
        CodeSigner approved = null;
        try (var jar = new JarFile(args[0], true)) {
            var entries = jar.entries();
            while (entries.hasMoreElements()) {
                var entry = entries.nextElement();
                String name = entry.getName();
                if (!names.add(name)) throw new SecurityException("Duplicate bundle entry");
                if (entry.isDirectory() || name.matches("META-INF/(MANIFEST[.]MF|[^/]+[.](SF|RSA|DSA|EC))")) {
                    continue;
                }
                // JarFile authenticates the entry only after the entire stream is consumed.
                try (var input = jar.getInputStream(entry)) {
                    input.transferTo(OutputStream.nullOutputStream());
                }
                var signers = entry.getCodeSigners();
                if (signers == null || signers.length != 1) {
                    throw new SecurityException("Unsigned or multiply signed bundle entry");
                }
                if (approved == null) {
                    var leaf = (X509Certificate) signers[0].getSignerCertPath().getCertificates().getFirst();
                    leaf.checkValidity();
                    var digest = MessageDigest.getInstance("SHA-256").digest(leaf.getEncoded());
                    if (!HexFormat.of().formatHex(digest).equalsIgnoreCase(args[1])) {
                        throw new SecurityException("Unexpected upload certificate");
                    }
                    approved = signers[0];
                } else if (!approved.equals(signers[0])) {
                    throw new SecurityException("Inconsistent bundle signer");
                }
            }
        }
        if (approved == null || !names.contains("base/manifest/AndroidManifest.xml")) {
            throw new SecurityException("Missing signed base manifest");
        }
        System.out.println("Verified bundle payload signatures and upload certificate SHA-256.");
    }
}
