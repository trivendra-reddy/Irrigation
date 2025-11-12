// server.js
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

// Create Express App
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// --- ENV Variables ---
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'supersecrettoken';

// --- MongoDB Connection ---
mongoose
  .connect(MONGO_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.error("❌ MongoDB Error:", err));

// --- Schemas & Models ---
// User Schema
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
});
const User = mongoose.model("User", userSchema);

// Method Schema
const methodSchema = new mongoose.Schema({
  crop: String,
  soil: String,
  water: String,
  area: String,
  recommended_method: String,
  description: String,
  video_url: String,
  image_url: String,
});
const Method = mongoose.model("Method", methodSchema);

// Feedback Schema
const feedbackSchema = new mongoose.Schema({
  name: String,
  email: String,
  rating: Number,
  like: String,
  improve: String,
  comments: String,
  createdAt: { type: Date, default: Date.now },
});
const Feedback = mongoose.model("Feedback", feedbackSchema);

// --- Simple Admin Auth Middleware ---
function requireAdminAuth(req, res, next) {
  const auth = req.headers['authorization'];
  if (auth && auth.startsWith('Bearer ') && auth.split(' ')[1] === ADMIN_TOKEN) {
    return next();
  }
  res.status(401).json({ message: 'Unauthorized: Admin only.' });
}

// --- Routes ---

// Admin Login
app.post('/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    return res.json({ token: ADMIN_TOKEN });
  }
  res.status(401).json({ message: 'Invalid admin credentials.' });
});

// Delete feedback by ID (admin only)
app.delete('/feedbacks/:id', requireAdminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await Feedback.findByIdAndDelete(id);
    if (result) {
      res.json({ message: 'Feedback deleted.' });
    } else {
      res.status(404).json({ message: 'Feedback not found.' });
    }
  } catch (err) {
    res.status(500).json({ message: 'Server error while deleting feedback.' });
  }
});

// Register User
app.post("/register", async (req, res) => {
  try {
    const { username, password, confirm } = req.body;

    if (!username || !password || !confirm) {
      return res.status(400).json({ message: "Please fill in all fields." });
    }

    if (password !== confirm) {
      return res.status(400).json({ message: "Passwords do not match." });
    }

    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.status(400).json({ message: "Username already exists." });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({ username, password: hashedPassword });
    await newUser.save();

    res.status(201).json({ message: "User registered successfully!" });
  } catch (error) {
    console.error("Registration Error:", error);
    res.status(500).json({ message: "Server error during registration." });
  }
});

// Login User
app.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await User.findOne({ username });
    if (!user) return res.status(400).json({ message: "Invalid credentials." });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: "Invalid credentials." });

    res.status(200).json({ message: "Login successful!" });
  } catch (error) {
    console.error("Login Error:", error);
    res.status(500).json({ message: "Server error during login." });
  }
});

// Suggest Irrigation Method
app.post("/suggest", async (req, res) => {
  try {
    const { crop, soil, water } = req.body;

    const method = await Method.findOne({
      crop: { $regex: new RegExp(`^${crop}$`, "i") },
      soil: { $regex: new RegExp(`^${soil}$`, "i") },
      water: { $regex: new RegExp(`^${water}$`, "i") },
    });

    if (method) {
      res.json({
        method: method.recommended_method,
        description: method.description,
        video: method.video_url,
        image: method.image_url,
      });
    } else {
      res.json({ message: "❌ No irrigation method found for your input." });
    }
  } catch (err) {
    console.error("Suggestion Error:", err);
    res.status(500).json({ message: "⚠️ Server Error" });
  }
});




// Get Registered Users Count (admin only)
app.get("/users/count", requireAdminAuth, async (req, res) => {
  try {
    const count = await User.countDocuments();
    res.status(200).json({ count });
  } catch (error) {
    console.error("Count Users Error:", error);
    res.status(500).json({ message: "Server error while fetching user count." });
  }
});

// Submit Feedback
app.post("/api/feedback", async (req, res) => {
  try {
    const { name, email, rating, like, improve, comments } = req.body;
    const feedback = new Feedback({ name, email, rating, like, improve, comments });
    await feedback.save();
    res.status(201).json({ message: "Feedback submitted successfully!" });
  } catch (err) {
    console.error("Feedback Error:", err);
    res.status(500).json({ message: "Server error while submitting feedback." });
  }
});

// Get All Feedback (admin only)
app.get("/feedbacks", requireAdminAuth, async (req, res) => {
  try {
    const feedbacks = await Feedback.find().sort({ createdAt: -1 });
    res.json(feedbacks);
  } catch (err) {
    console.error("Fetch Feedback Error:", err);
    res.status(500).json({ message: "Server error while fetching feedbacks." });
  }
});

// Serve Frontend Static Files
app.use(express.static(path.join(__dirname, "../frontend")));
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/main.html"));
});

// Start Server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
