import express from "express";
import cors from "cors";
import fs from "fs";

const app = express();
const PORT = 3000;
const DATA_FILE = "./data.json";
const USERS_FILE = "./users.json";

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// ---------- Helpers ----------
function readJSON(file) {
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify([]));
  }
  return JSON.parse(fs.readFileSync(file, "utf-8"));
}

function saveJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// Simple token generator (not production-grade, but fine for a demo project)
function generateToken() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Middleware: check token and attach userId to request
function requireAuth(req, res, next) {
  const token = req.headers["authorization"];
  if (!token) return res.status(401).json({ error: "No token provided" });

  const users = readJSON(USERS_FILE);
  const user = users.find((u) => u.token === token);
  if (!user) return res.status(401).json({ error: "Invalid token" });

  req.userId = user.id;
  next();
}

// ---------- Auth Routes ----------
app.post("/api/signup", (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: "All fields are required" });
  }

  const users = readJSON(USERS_FILE);
  if (users.find((u) => u.email === email)) {
    return res.status(400).json({ error: "Email already registered" });
  }

  const newUser = {
    id: Date.now().toString(),
    name,
    email,
    password, // NOTE: plain text for demo purposes only — see note below
    token: generateToken(),
  };

  users.push(newUser);
  saveJSON(USERS_FILE, users);

  res.status(201).json({ token: newUser.token, name: newUser.name });
});

app.post("/api/login", (req, res) => {
  const { email, password } = req.body;
  const users = readJSON(USERS_FILE);

  const user = users.find((u) => u.email === email && u.password === password);
  if (!user) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  // Refresh token on login
  user.token = generateToken();
  saveJSON(USERS_FILE, users);

  res.json({ token: user.token, name: user.name });
});

// ---------- Expense Routes (now protected) ----------
app.get("/api/expenses", requireAuth, (req, res) => {
  const expenses = readJSON(DATA_FILE);
  const userExpenses = expenses.filter((exp) => exp.userId === req.userId);
  res.json(userExpenses);
});

app.post("/api/expenses", requireAuth, (req, res) => {
  const { title, amount, category } = req.body;

  if (!title || !amount || !category) {
    return res.status(400).json({ error: "Title, amount, and category are required" });
  }

  const expenses = readJSON(DATA_FILE);
  const newExpense = {
    id: Date.now().toString(),
    userId: req.userId,
    title,
    amount: parseFloat(amount),
    category,
    date: new Date().toISOString(),
  };

  expenses.push(newExpense);
  saveJSON(DATA_FILE, expenses);
  res.status(201).json(newExpense);
});

app.delete("/api/expenses/:id", requireAuth, (req, res) => {
  const expenses = readJSON(DATA_FILE);
  const filtered = expenses.filter(
    (exp) => !(exp.id === req.params.id && exp.userId === req.userId)
  );
  saveJSON(DATA_FILE, filtered);
  res.json({ message: "Deleted successfully" });
});

app.get("/api/summary", requireAuth, (req, res) => {
  const expenses = readJSON(DATA_FILE);
  const userExpenses = expenses.filter((exp) => exp.userId === req.userId);
  const total = userExpenses.reduce((sum, exp) => sum + exp.amount, 0);

  const byCategory = {};
  userExpenses.forEach((exp) => {
    byCategory[exp.category] = (byCategory[exp.category] || 0) + exp.amount;
  });

  res.json({ total, byCategory });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});