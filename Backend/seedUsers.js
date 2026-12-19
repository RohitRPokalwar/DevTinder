/**
 * FILE: seedUsers.js   (run from the Backend folder, TEST DATABASES ONLY)
 * SUMMARY: Adds 30 invented developer profiles (priya.sharma@example.com ...) for testing the feed.
 * Safety: refuses to run when NODE_ENV=production, shows the database and needs --yes,
 * and will not run twice. The shared password comes from SEED_PASSWORD, or a random one
 * is generated and printed once. These @example.com addresses cannot receive email.
 *   PowerShell:  node seedUsers.js --yes
 */
require("dotenv").config({ path: "./src/config/.env" });
const crypto = require("crypto");
const mongoose = require("mongoose");
const connectDB = require("./src/config/database");
const UserMatchStack = require("./src/models/user.model");
const bcrypt = require("bcrypt");

// 30 realistic (but invented) developer profiles. Names are common Indian names, not real people.
// Photos are illustrated DiceBear avatars (no real person's photo is used).
// firstName must be 4+ letters (the User schema rule), age 18+, gender male | female | other.
const PROFILES = [
  ["Priya", "Sharma", 24, "female", ["React", "Node.js", "MongoDB"], "Full-stack developer who loves building clean UIs. Looking for a teammate for hackathons."],
  ["Rohan", "Patel", 26, "male", ["Java", "Spring Boot", "MySQL"], "Backend engineer. I enjoy system design and mentoring juniors."],
  ["Ananya", "Iyer", 23, "female", ["Python", "Machine Learning", "SQL"], "Data science student. Kaggle regular, always up for a project."],
  ["Karan", "Mehta", 27, "male", ["TypeScript", "Next.js", "PostgreSQL"], "Building SaaS side projects at night. Open to co-founders."],
  ["Neha", "Kulkarni", 25, "female", ["React", "TypeScript", "Figma"], "Frontend developer with a design background. Accessibility matters to me."],
  ["Arjun", "Reddy", 28, "male", ["Go", "Docker", "Kubernetes"], "DevOps engineer. I automate everything and love cloud infrastructure."],
  ["Sneha", "Nair", 22, "female", ["Flutter", "Dart", "Firebase"], "Mobile developer. Published two apps on the Play Store."],
  ["Vikram", "Singh", 30, "male", ["Node.js", "Express", "Redis"], "Tech lead. Into performance tuning and API design."],
  ["Meera", "Joshi", 24, "female", ["Python", "Django", "AWS"], "Backend developer and open-source contributor."],
  ["Aditya", "Verma", 21, "male", ["C++", "Algorithms", "Competitive Programming"], "Final-year student, Codeforces specialist. Let's solve problems together."],
  ["Isha", "Gupta", 26, "female", ["React", "GraphQL", "Node.js"], "Product-minded engineer. Love turning ideas into shipped features."],
  ["Rahul", "Desai", 29, "male", ["Java", "Kafka", "Microservices"], "Distributed systems enthusiast. Coffee, code and cricket."],
  ["Kavya", "Menon", 23, "female", ["Angular", "TypeScript", "RxJS"], "Frontend engineer who enjoys writing tests and clean components."],
  ["Siddharth", "Rao", 31, "male", ["Rust", "C++", "Systems Programming"], "Systems programmer. Interested in databases and compilers."],
  ["Pooja", "Bhat", 25, "female", ["Vue.js", "Laravel", "MySQL"], "Freelance web developer. Happy to collaborate on client projects."],
  ["Aarav", "Chopra", 20, "male", ["JavaScript", "React", "Tailwind CSS"], "Second-year student learning in public. Looking for study buddies."],
  ["Diya", "Pillai", 27, "female", ["Kotlin", "Android", "Jetpack Compose"], "Android developer. I enjoy building smooth, polished mobile experiences."],
  ["Nikhil", "Shah", 28, "male", ["Python", "FastAPI", "PostgreSQL"], "API developer. Big fan of typed Python and good documentation."],
  ["Tanvi", "Kapoor", 24, "female", ["UI/UX", "Figma", "React"], "Designer who codes. Let's build something beautiful."],
  ["Harsh", "Jain", 25, "male", ["Node.js", "MongoDB", "Socket.io"], "Real-time apps are my thing: chat, live dashboards, multiplayer."],
  ["Riya", "Malhotra", 22, "female", ["Java", "Data Structures", "Spring Boot"], "Preparing for placements and building a banking-app project."],
  ["Varun", "Agarwal", 32, "male", ["AWS", "Terraform", "Python"], "Cloud architect. Happy to talk about scaling and cost control."],
  ["Shreya", "Banerjee", 26, "female", ["React Native", "JavaScript", "Redux"], "Cross-platform mobile developer. Remote-first and loving it."],
  ["Yash", "Thakur", 23, "male", ["Cybersecurity", "Python", "Linux"], "CTF player and bug-bounty beginner. Security is fun."],
  ["Divya", "Naidu", 29, "female", ["Data Engineering", "Spark", "SQL"], "Data engineer building pipelines. Love tidy schemas."],
  ["Manav", "Saxena", 24, "male", ["Unity", "C#", "Game Development"], "Indie game developer looking for artists and sound designers."],
  ["Anjali", "Pandey", 27, "female", ["Node.js", "TypeScript", "NestJS"], "Backend developer who enjoys clean architecture."],
  ["Kunal", "Bose", 33, "male", ["PHP", "Laravel", "Vue.js"], "Ten years of web development. Now mentoring and building tools."],
  ["Swati", "Hegde", 25, "female", ["Python", "TensorFlow", "Computer Vision"], "ML engineer working on image recognition projects."],
  ["Tejas", "Kamat", 22, "male", ["Go", "gRPC", "PostgreSQL"], "Learning backend engineering by building small services."],
];

const seedUsers = async () => {
  try {
    if (process.env.NODE_ENV === "production") {
      console.error("Refusing to run: NODE_ENV is production.");
      process.exit(1);
    }

    await connectDB();
    console.log(`Database connected: "${mongoose.connection.name}"`);

    if (!process.argv.includes("--yes")) {
      console.log("This will add 30 sample users to that database.");
      console.log("Run again with --yes if that is the database you want.");
      process.exit(0);
    }

    const already = await UserMatchStack.countDocuments({ emailId: /@example\.com$/ });
    if (already > 0) {
      console.log(`Found ${already} @example.com users already. Nothing was added.`);
      process.exit(0);
    }

    // Strong shared password: from SEED_PASSWORD, or random (printed once below)
    const password = process.env.SEED_PASSWORD || crypto.randomBytes(8).toString("hex") + "Aa1!";
    const passwordHash = await bcrypt.hash(password, 10);

    const usersToInsert = PROFILES.map(([firstName, lastName, age, gender, skills, about], i) => ({
      firstName,
      lastName,
      emailId: `${firstName}.${lastName}@example.com`.toLowerCase(),
      password: passwordHash,
      age,
      gender,
      skills,
      about,
      photoUrl: `https://api.dicebear.com/9.x/avataaars/svg?seed=${firstName}${lastName}`,
      isPremium: i % 6 === 0,
    }));

    await UserMatchStack.insertMany(usersToInsert);
    console.log(`${usersToInsert.length} users inserted successfully!`);
    console.log("Login with any of them, for example priya.sharma@example.com");
    if (!process.env.SEED_PASSWORD) console.log(`Their password (shown once): ${password}`);
    process.exit(0);
  } catch (err) {
    console.error("Error seeding users:", err);
    process.exit(1);
  }
};

seedUsers();
