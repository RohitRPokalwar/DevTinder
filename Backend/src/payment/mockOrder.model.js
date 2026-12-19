// FILE: payment/mockOrder.model.js
// The FAKE gateway's own memory of orders.
// A real gateway (Razorpay) keeps this on ITS servers. We keep it in a separate
// collection ("mockorders") so the gateway and our app only talk through the order
// id and the signed webhook, exactly like they would with a real company.

const mongoose=require("mongoose");

const mockOrderSchema= new mongoose.Schema(
    {
        orderId: {type: String , required:true},
        amount:{type:Number , required:true},
        currency:{type:String , default:"INR"},
        status:{
            type:String,
            enum:["created" , "paid" , "failed"],
            default:"created",
        },
        notifyUrl:{type:String},
    },
    {timestamps:true}
);

mockOrderSchema.index({orderId:1},{unique:true});
module.exports=mongoose.model("MockOrder" , mockOrderSchema);