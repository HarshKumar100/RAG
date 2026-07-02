const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure Multer storage to save user files in uploads/<user_id>/
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // req.user is set by the auth middleware which runs before this
    const userId = req.user ? (req.user._id || req.user.id || 'guest').toString() : 'guest';
    const uploadDir = path.join(__dirname, '../uploads', userId);
    
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Add timestamp prefix to prevent file collision, sanitise spaces
    const cleanFileName = file.originalname.replace(/\s+/g, '_');
    cb(null, `${Date.now()}_${cleanFileName}`);
  }
});

// File filter to restrict file types
const fileFilter = (req, file, cb) => {
  const allowedExtensions = ['.pdf', '.docx', '.txt'];
  const ext = path.extname(file.originalname).toLowerCase();
  
  if (allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only PDF, DOCX, and TXT files are allowed.'), false);
  }
};

// Multer upload configuration with 10MB limit
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

module.exports = upload;
