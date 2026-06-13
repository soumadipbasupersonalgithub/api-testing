const path = require("path");
const dotenv = require("dotenv");

function loadEnv() {
  // Pass env via CLI:  ENV=qa node server.js  or  ENV=stage node server.js
  const env = process.env.ENV || "qa"; // default to QA
  const envFile = path.resolve(__dirname, `.env.${env}`);

  const result = dotenv.config({ path: envFile });

  if (result.error) {
    console.error(`Could not load ${envFile}. Make sure .env.${env} exists.`);
    process.exit(1);
  }

  console.log(`Environment loaded: ${env} (from ${envFile})`);
}

module.exports = loadEnv;
