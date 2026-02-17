require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// MongoDB Models
mongoose.connect(process.env.MONGO_URI);

const UserSchema = new mongoose.Schema({
  telegramId: Number,
  balance: Number,
  depositAddress: String,
  totalDeposited: Number,
  totalWithdrawn: Number
});

const BetSchema = new mongoose.Schema({
  userId: mongoose.Schema.Types.ObjectId,
  amount: Number,
  cashedOut: Boolean,
  cashOutMultiplier: Number
});

const User = mongoose.model('User', UserSchema);
const Bet = mongoose.model('Bet', BetSchema);

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

let currentMultiplier = 1.0;
let crashPoint = 0;
let isRunning = false;
let interval;

// Provably Fair Generator
function generateCrashPoint() {
    const serverSeed = crypto.randomBytes(32).toString("hex");
    const hash = crypto.createHash("sha256").update(serverSeed).digest("hex");
    const num = parseInt(hash.substring(0, 13), 16);
    const crash = (100 / (1 - num / Math.pow(2, 52))) / 100;
    return Math.max(1.01, crash);
}

function startRound() {
    currentMultiplier = 1.0;
    crashPoint = generateCrashPoint();
    isRunning = true;

    interval = setInterval(async () => {
        currentMultiplier += 0.02;

        if(currentMultiplier >= crashPoint) {
            clearInterval(interval);
            isRunning = false;
            io.emit("crash", crashPoint.toFixed(2));

            // باخت تمام شرط‌هایی که برداشت نکردند
            const activeBets = await Bet.find({ cashedOut: false });
            for(let bet of activeBets) {
                bet.cashedOut = true;
                bet.cashOutMultiplier = 0;
                await bet.save();
            }

            setTimeout(startRound, 3000);
        } else {
            io.emit("multiplier", currentMultiplier.toFixed(2));
        }
    }, 100);
}

io.on("connection", (socket) => {
    socket.emit("connected", { msg: "Welcome!" });

    // ثبت شرط کاربر
    socket.on("startBet", async ({ userId, amount }) => {
        if(!isRunning) return;
        const user = await User.findById(userId);
        if(user.balance < amount) return;

        user.balance -= amount;
        await user.save();

        const bet = new Bet({ userId, amount, cashedOut: false });
        await bet.save();
    });

    // CashOut کاربر
    socket.on("cashout", async ({ userId }) => {
        if(!isRunning) return;
        const bet = await Bet.findOne({ userId, cashedOut: false });
        if(!bet) return;

        bet.cashedOut = true;
        bet.cashOutMultiplier = currentMultiplier;
        await bet.save();

        const user = await User.findById(userId);
        user.balance += bet.amount * currentMultiplier;
        await user.save();
    });
});

server.listen(5000, () => {
    console.log("Server running on port 5000");
    startRound();
});