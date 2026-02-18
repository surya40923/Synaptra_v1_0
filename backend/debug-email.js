const nodemailer = require("nodemailer");
const dotenv = require("dotenv");

dotenv.config({ path: "./config.env" });

const testPort = async (port, secure) => {
  console.log(`\n--- Testing Port ${port} (Secure: ${secure}) ---`);
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: port,
    secure: secure,
    auth: { user, pass },
    tls: { rejectUnauthorized: false }, // loosening security for debugging
    connectionTimeout: 10000, // 10 seconds
    greetingTimeout: 10000
  });

  try {
    await transporter.verify();
    console.log(`✅ Connection Successful on Port ${port}`);
    
    const info = await transporter.sendMail({
      from: `"Debug" <${user}>`,
      to: user, 
      subject: `Test Port ${port}`,
      text: "Working!",
    });
    console.log(`✅ Email sent via Port ${port}: ${info.messageId}`);
  } catch (error) {
    console.error(`❌ Failed on Port ${port}:`, error.code);
    if (error.code === 'ESOCKET') console.log("-> Firewall/Antivirus blocking connection.");
    if (error.code === 'EAUTH') console.log("-> Invalid Credentials (Check App Password).");
  }
};

const runTests = async () => {
  await testPort(587, false);
  await testPort(465, true);
};

runTests();
