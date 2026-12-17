/**
 * FILE: utils/validation.js
 * SUMMARY: Checks data coming from the frontend before it is saved.
 *  - validateSignUpData:   new account (names, email, strong typed password)
 *  - validateEditProfileData: profile edit (allowed fields only, sensible sizes)
 * Both throw an Error (or return false) so the route can reply with 400.
 */
const validator = require("validator");

const validateSignUpData = (req) => {
  const { firstName, lastName, emailId, password } = req.body;
  // Every field must be text (a JSON object or number could behave like a database operator)
  if ([firstName, lastName, emailId, password].some((v) => typeof v !== "string")) {
    throw new Error("Name, email and password must be text");
  }
  if (!firstName || !lastName) {
    throw new Error("Name is not valid!");
  } else if (!validator.isEmail(emailId)) {
    throw new Error("Email is not valid!");
  } else if (!validator.isStrongPassword(password)) {
    throw new Error("Please enter a strong Password!");
  }
};

const validateEditProfileData = (req) => {
  const allowedEditFields = [
    "firstName",
    "lastName",
    "photoUrl",
    "gender",
    "age",
    "about",
    "skills",
  ];

  const isEditAllowed = Object.keys(req.body).every((field) =>
    allowedEditFields.includes(field)
  );
  if(!isEditAllowed) return false;

  //There are some Restrictions
  if(req.body.about!==undefined && String(req.body.about).length>300){
    throw new Error("About must be 300 characters or less");
  }
  if (req.body.skills !== undefined) {
    const { skills } = req.body;
    if (!Array.isArray(skills) || skills.length > 20 || skills.some((s) => typeof s !== "string" || s.length > 40)) {
      throw new Error("Skills must be a list of up to 20 items, each up to 40 characters");
    }
  }
  if (req.body.photoUrl !== undefined && String(req.body.photoUrl).length > 500) {
    throw new Error("Photo URL must be 500 characters or less");
  }
  return isEditAllowed;
};

module.exports = {
  validateSignUpData,
  validateEditProfileData,
};
