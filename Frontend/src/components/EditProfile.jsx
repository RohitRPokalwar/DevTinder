import React, { useState } from 'react'
import axios from 'axios';
import { useDispatch, useSelector } from 'react-redux';
import { addUser } from '../utils/userSlice';
import UserCard from './UserCard';
import { useNavigate } from 'react-router';

function EditProfile({user}) {
  const dispatch = useDispatch();
  const navigate= useNavigate();
  const [firstName, setFirstName] = useState(user?.firstName || "");
  const [lastName, setLastName] = useState(user?.lastName || "");
  const [photoUrl, setPhotoUrl] = useState(user?.photoUrl || "");
  const [about, setAbout] = useState(user?.about || "");
  const [skills, setSkills] = useState(user?.skills?.join(", ") || "");
  const [age, setAge] = useState(user?.age ?? "");
  const [gender, setGender] = useState(user?.gender || "");
  const [uploading, setUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showToast, setShowToast] = useState(false);

  // Upload a photo file: the server checks the type (JPG, PNG, WebP) and size (max 2 MB)
  const handlePhotoFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be chosen again
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrorMessage("Please choose a JPG, PNG or WebP image");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMessage("The image must be 2 MB or smaller");
      return;
    }
    setErrorMessage("");
    setUploading(true);
    try {
      const res = await axios.post("/api/profile/photo", file, {
        headers: { "Content-Type": file.type },
      });
      setPhotoUrl(res.data.photoUrl);
      dispatch(addUser(res.data));
    } catch (err) {
      setErrorMessage(String(err.response?.data || "Upload failed").replace(/^ERROR:\s*/, ""));
    } finally {
      setUploading(false);
    }
  };
  
  const handleSave = async () => {
    setErrorMessage("");
    try {
      const res = await axios.patch(
        "/api/profile/update",
        {
          firstName, lastName, photoUrl, about,
          skills: skills.split(",").map(s => s.trim()).filter(Boolean),
          // age and gender are sent only when filled in
          ...(age !== "" && { age: Number(age) }),
          ...(gender && { gender }),
        },
        { withCredentials: true }
      );
      dispatch(addUser(res.data));
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
      setTimeout(() => navigate('/'), 3000);
    } catch (err) {
      setErrorMessage(err.response?.data || "Something went wrong");
    }
  };

  return (
    <div className="flex flex-col items-center gap-6 my-4 mx-4 lg:flex-row lg:items-stretch lg:justify-center lg:my-0 lg:mx-10">
    <div className="flex justify-center items-center lg:min-h-[80vh] lg:mx-10">
      <div className="card bg-base-200 w-96 max-w-[calc(100vw-2rem)] shadow-xl">
        <div className="card-body">
          <h2 className="card-title justify-center text-2xl">Edit Profile</h2>

          <fieldset className="fieldset">
            <label className="label" htmlFor="firstName">First Name</label>
            <input
              type="text"
              id="firstName"
              className="input input-bordered w-full"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />

            <label className="label mt-3" htmlFor="lastName">Last Name</label>
            <input
              type="text"
              id="lastName"
              className="input input-bordered w-full"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />

            <label className="label mt-3" htmlFor="photoFile">Upload a photo (JPG, PNG or WebP, max 2 MB)</label>
            <input
              type="file"
              id="photoFile"
              accept="image/jpeg,image/png,image/webp"
              className="file-input file-input-bordered w-full"
              onChange={handlePhotoFile}
              disabled={uploading}
            />
            {uploading && <span className="loading loading-spinner loading-sm mt-1"></span>}

            <label className="label mt-3" htmlFor="photoUrl">...or paste a Photo URL</label>
            <input
              type="text"
              id="photoUrl"
              className="input input-bordered w-full"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
            />

            <div className="flex gap-3 mt-3">
              <div className="flex-1">
                <label className="label" htmlFor="age">Age</label>
                <input
                  type="number"
                  id="age"
                  min="18"
                  max="100"
                  className="input input-bordered w-full"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                />
              </div>
              <div className="flex-1">
                <label className="label" htmlFor="gender">Gender</label>
                <select
                  id="gender"
                  className="select select-bordered w-full"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                >
                  <option value="">Not set</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <label className="label mt-3" htmlFor="about">About</label>
            <textarea
              id="about"
              className="textarea textarea-bordered w-full"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
            />

            <label className="label mt-3" htmlFor="skills">Skills (comma separated)</label>
            <input
              type="text"
              id="skills"
              className="input input-bordered w-full"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
            />
          </fieldset>

          <p className="text-red-500">{errorMessage}</p>

          <div className="card-actions mt-5">
            <button className="btn btn-primary w-full" onClick={handleSave}>
              Save Profile
            </button>
          </div>
        </div>
      </div>

      {showToast && (
        <div className="toast toast-bottom toast-end">
          <div className="alert alert-success">
            <span>Profile saved successfully!</span>
          </div>
        </div>
      )}
    </div>
    <UserCard user={{firstName , lastName , photoUrl , about , age, gender, skills: skills.split(",").map(s => s.trim()).filter(Boolean)}}/>
    </div>
  );
}

export default EditProfile;
