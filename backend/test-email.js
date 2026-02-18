const nodemailer = require("nodemailer");
const dotenv = require("dotenv");

// Explicitly load config.env
dotenv.config({ path: "./config.env" });

const sendTestEmail = async () => {
  console.log("--- Email Test Start ---");
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  console.log("User:", user);
  // Show first/last char to check for hidden quotes/spaces
  if (pass) {
    console.log(`Pass: ${pass.substring(0, 1)}***${pass.substring(pass.length - 1)} (Length: ${pass.length})`);
  } else {
    console.log("Pass: MISSING");
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false, // true for 465, false for other ports
    auth: {
      user: user,
      pass: pass,
    },
    tls: {
      rejectUnauthorized: false // Helps if some local network issues
    }
  });

  try {
    console.log("Verifying transporter...");
    await transporter.verify();
    console.log("✅ Server is ready to take our messages");

    console.log("Sending mail...");
    const info = await transporter.sendMail({
      from: `"Test" <${user}>`,
      to: user, 
      subject: "Test Email from Synaptra (Updated)",
      text: "If you see this, email is working with explicit SMTP!",
    });

    console.log("✅ Email sent: %s", info.messageId);
  } catch (error) {
    console.error("❌ Error:", error);
  }
  console.log("--- Email Test End ---");
};

sendTestEmail();
