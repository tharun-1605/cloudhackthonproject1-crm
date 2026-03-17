const { SESClient, SendEmailCommand } = require("@aws-sdk/client-ses");

const client = new SESClient({
  region: process.env.AWS_REGION || "ap-south-1"
});

async function sendEmail({ to, subject, message }) {
  const mode = process.env.EMAIL_MODE || "console";

  if (mode !== "ses") {
    console.log(`[email:${mode}] to=${to} subject=${subject} message=${message}`);
    return { mode, delivered: true };
  }

  const command = new SendEmailCommand({
    Source: process.env.SES_FROM_EMAIL,
    Destination: { ToAddresses: [to] },
    Message: {
      Subject: { Data: subject },
      Body: {
        Text: { Data: message }
      }
    }
  });

  await client.send(command);
  return { mode: "ses", delivered: true };
}

module.exports = { sendEmail };

