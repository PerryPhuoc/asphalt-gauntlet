
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";

async function main() {
  const secret = new OTPAuth.Secret({ size: 20 });

  const totp = new OTPAuth.TOTP({
    issuer: "Asphalt Gauntlet",
    label: "Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });

  console.log("\n=== ASPHALT GAUNTLET ADMIN ENROLLMENT ===\n");
  console.log("1. Scan this QR code with your authenticator app:\n");

  const qr = await QRCode.toString(totp.toString(), {
    type: "terminal",
    small: true,
  });

  console.log(qr);
  console.log("\n2. Add this secret to your .env file:\n");
  console.log(`ADMIN_TOTP_SECRET="${secret.base32}"`);

  console.log("\n3. Keep this secret private.");
  console.log("   Do not commit it or share the QR code.\n");
}

main().catch((error) => {
  console.error("Failed to generate TOTP enrollment:", error);
  process.exitCode = 1;
});
