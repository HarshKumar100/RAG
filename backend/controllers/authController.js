const jsonDb = require('../utils/jsonDb');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// Generate JWT helper
const generateToken = (id) => {
  return jwt.sign(
    { id },
    process.env.JWT_SECRET || 'super_secret_legal_rag_token_key_123!',
    { expiresIn: '30d' }
  );
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Please enter all fields' });
    }

    // Check if user exists in local JSON database
    const userExists = await jsonDb.findOne('users', { email: email.toLowerCase() });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'User already exists with this email' });
    }

    // Hash password manually
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create user in local JSON database
    const user = await jsonDb.create('users', {
      name,
      email: email.toLowerCase(),
      password: hashedPassword
    });

    if (user) {
      res.status(201).json({
        success: true,
        data: {
          _id: user._id,
          name: user.name,
          email: user.email,
          token: generateToken(user._id)
        }
      });
    } else {
      res.status(400).json({ success: false, message: 'Invalid user data' });
    }
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ success: false, message: 'Server error during registration' });
  }
};

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Handle Local Counsel Mode Bypass
    if (email === 'counsel@local.firm' && password === 'localmode') {
      // Find or create default counselor account
      let localUser = await jsonDb.findOne('users', { email: 'counsel@local.firm' });
      if (!localUser) {
        const salt = await bcrypt.genSalt(10);
        const hash = await bcrypt.hash('localmode', salt);
        localUser = await jsonDb.create('users', {
          name: 'Local Counsel',
          email: 'counsel@local.firm',
          password: hash
        });
      }
      return res.status(200).json({
        success: true,
        data: {
          _id: localUser._id,
          name: localUser.name,
          email: localUser.email,
          token: generateToken(localUser._id)
        }
      });
    }

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please enter all fields' });
    }

    // Find user
    const user = await jsonDb.findOne('users', { email: email.toLowerCase() });
    if (user && (await bcrypt.compare(password, user.password))) {
      res.status(200).json({
        success: true,
        data: {
          _id: user._id,
          name: user.name,
          email: user.email,
          token: generateToken(user._id)
        }
      });
    } else {
      res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error during login' });
  }
};

module.exports = {
  registerUser,
  loginUser
};
