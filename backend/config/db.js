const fs = require('fs');
const path = require('path');

const connectDB = async () => {
  try {
    const dbDir = path.join(__dirname, '../local_db');
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    console.log('Local JSON Database Initialised Successfully!');
    console.log(`Storage location: ${dbDir}`);
  } catch (error) {
    console.error('Failed to initialise local JSON database:', error);
    process.exit(1);
  }
};

module.exports = connectDB;
