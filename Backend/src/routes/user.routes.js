/**
 * FILE: routes/user.routes.js
 * SUMMARY: Read-only routes for the main screens (all start with /api, login needed):
 *   GET /user/feed                 swipe cards, best match first (shared skills +10, premium +5)
 *   GET /user/Allconnections       people I am connected with (accepted)
 *   GET /user/connections/recived  requests sent TO me that are waiting
 *   GET /user/mutual-connections   "People You May Know": friends of my friends (2 steps out)
 * The feed hides people I already reacted to (ignore only hides for the one who ignored).
 */
const express=require('express')
const userRouter=express.Router();

const {userAuth} = require("../middlewares/auth.middleware");
const connectionRequest = require("../models/connectionRequest.model");
const UserDevTinder = require("../models/user.model");
const PriorityQueue = require("../utils/PriorityQueue");

// Mutual Connections / friends of friends (graph traversal, 2 levels)
userRouter.get("/user/mutual-connections", userAuth, async (req, res) => {
    try {
        const loggedInUserId = req.user._id.toString();

        // 1. Get all accepted connections of the logged-in user, populating name info
        const directConnections = await connectionRequest.find({
            $or: [
                { toUserId: loggedInUserId, status: "accepted" },  
                { fromUserId: loggedInUserId, status: "accepted" }
            ]
        }).populate("fromUserId", "firstName lastName")
          .populate("toUserId", "firstName lastName");

        // Full name without "undefined" when lastName is empty
        const fullName = (u) => [u.firstName, u.lastName].filter(Boolean).join(" ");

        const myConnections = new Map(); // userId -> Name
        directConnections.forEach(conn => {
            const from = conn.fromUserId;
            const to = conn.toUserId;
            if (!from || !to) return; // a deleted user, skip
            if (from._id.toString() === loggedInUserId) {
                myConnections.set(to._id.toString(), fullName(to));
            } else {
                myConnections.set(from._id.toString(), fullName(from));
            }
        });

        // 2. Look one more level out: friends of my friends (2nd degree)
        const visited = new Set(myConnections.keys());
        visited.add(loggedInUserId); // Don't recommend ourselves

        // Also skip people I already sent a request to, or who sent me one
        // (ignored people are allowed, you may still connect with them)
        const existingRecords = await connectionRequest.find({
            status: { $ne: "ignore" },
            $or: [{ fromUserId: loggedInUserId }, { toUserId: loggedInUserId }]
        }).select("fromUserId toUserId");
        existingRecords.forEach(r => {
            visited.add(r.fromUserId.toString());
            visited.add(r.toUserId.toString());
        });

        // Assuming we want up to 2nd degree connections (friends of friends)
        const secondDegreeConnections = await connectionRequest.find({
            $and: [
                { status: "accepted" },
                {
                    $or: [
                        { toUserId: { $in: Array.from(myConnections.keys()) } },
                        { fromUserId: { $in: Array.from(myConnections.keys()) } }
                    ]
                }
            ]
        });

        const mutualFriendsMap = new Map(); // suggestedUserId -> Set of mutual friend names

        secondDegreeConnections.forEach(conn => {
            const from = conn.fromUserId.toString();
            const to = conn.toUserId.toString();

            if (myConnections.has(from) && !visited.has(to)) {
                if (!mutualFriendsMap.has(to)) {
                    mutualFriendsMap.set(to, new Set());
                }
                mutualFriendsMap.get(to).add(myConnections.get(from));
            } else if (myConnections.has(to) && !visited.has(from)) {
                if (!mutualFriendsMap.has(from)) {
                    mutualFriendsMap.set(from, new Set());
                }
                mutualFriendsMap.get(from).add(myConnections.get(to));
            }
        });

        const suggestedUserIds = Array.from(mutualFriendsMap.keys());

        const suggestedUsers = await UserDevTinder.find({
            _id: { $in: suggestedUserIds }
        }).select("firstName lastName photoUrl about skills isPremium");

        const responseData = suggestedUsers.map(user => {
            const userObj = user.toObject();
            userObj.mutualConnections = Array.from(mutualFriendsMap.get(user._id.toString()) || []);
            return userObj;
        });

        res.send(responseData);

    } catch (err) {
        console.error("mutual-connections error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});

//Check the all Connections
userRouter.get("/user/Allconnections" , userAuth , async (req , res)=>{
    try{
    const userID=req.user._id;
    const connectionAll = await connectionRequest.find({
           $or:[
            {toUserId:userID , status:"accepted"},
            {fromUserId:userID , status:"accepted"}
           ],
        })        .populate("fromUserId" , ["firstName"  , "lastName" , "photoUrl" , "about" , "skills" , "isPremium"])
            .populate("toUserId" , ["firstName"  , "lastName" , "photoUrl" , "about" , "skills" , "isPremium"]);

    const data=connectionAll
      .filter((row)=> row.fromUserId && row.toUserId) // skip deleted users
      .map((row)=>{
        if(row.fromUserId._id.toString()===userID.toString()){
           return row.toUserId;
        }
        return row.fromUserId;
    });
        res.send(data);
    }catch(err){
        console.error("Allconnections error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});


//View or Check all Connections Recived
userRouter.get("/user/connections/recived" , userAuth , async (req , res)=>{
    try{
    const userID=req.user._id;
    const connectionAll = await connectionRequest.find({
            toUserId:userID,
            status:"interested"
        }).populate("fromUserId" , ["firstName"  , "lastName" , "photoUrl" , "about" , "skills"]);
        res.send(connectionAll);
    }catch(err){
        console.error("connections/recived error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});

userRouter.get("/user/feed" , userAuth , async (req , res)=>{
    try{

        const loggedInUser=req.user;
        const page=Math.max(parseInt(req.query.page)||1, 1);
        const limit=Math.min(Math.max(parseInt(req.query.limit)||10, 1), 50);


        const skip=(page-1)*limit;

        //find all Connections (sent+recived)
        const ConnectionRequests=await connectionRequest.find({
            $or:[
                {fromUserId:loggedInUser._id},
                // Someone who ignored ME must not disappear from MY feed
                {toUserId:loggedInUser._id, status:{$ne:"ignore"}}
            ]
        }).select("fromUserId  toUserId");

        const hideUsers=new Set();

        ConnectionRequests.forEach(conn => {
            hideUsers.add(conn.fromUserId.toString());
            hideUsers.add(conn.toUserId.toString());
        });

        const users=await UserDevTinder.find({
            $and:[
                {_id : {$nin:Array.from(hideUsers)}},
                {_id : {$ne:loggedInUser._id}},
            ],
        }).select("firstName lastName isPremium photoUrl skills about");

        // My skills as a Set, built ONCE (not again for every candidate user)
        const mySkills = new Set((loggedInUser.skills || []).map(s => s.toLowerCase()));

        // Scoring algorithm: 10 points for every matching skill
        const calculateScore = (candidate) => {
            let score = 0;
            // Set removes repeats, so listing "React" twice cannot score twice
            new Set((candidate.skills || []).map(s => s.toLowerCase())).forEach(skill => {
                if(mySkills.has(skill)) score += 10; // High weight for matching skill
            });
            if (candidate.isPremium) score += 5; // Slight boost for premium users

            return score;
        };

        // Priority Queue (Max-Heap) based on compatibility score.
        // Equal scores: the newer account (bigger id) comes first, so the order is always the same.
        const scored = users.map(user => ({ user, score: calculateScore(user) }));
        const pq = PriorityQueue.fromArray(scored, (a, b) =>
            a.score > b.score ||
            (a.score === b.score && String(a.user._id) > String(b.user._id))
        );

        // Take out only as many as this page needs (skip + limit), best first
        const sortedUsers = [];
        while(!pq.isEmpty() && sortedUsers.length < skip + limit) {
            sortedUsers.push(pq.dequeue().user);
        }

        // Cut out the current page
        const paginatedUsers = sortedUsers.slice(skip, skip + limit);

        res.send(paginatedUsers);
    }catch(err){
        console.error("feed error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});
module.exports=userRouter;

