import React, { useState, useEffect } from 'react';
import { getAuth } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import styles from './ProfilePage.module.scss';

const ProfilePage = () => {
  const auth = getAuth();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [profilePictureFile, setProfilePictureFile] = useState(null);
  const [qrCodeFile, setQrCodeFile] = useState(null);
  const [profilePicturePreview, setProfilePicturePreview] = useState(null);
  const [qrCodePreview, setQrCodePreview] = useState(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setProfilePicturePreview(currentUser.photoURL);
        // Fetch full user details from our backend to get qrCodeURL
        try {
          const idToken = await currentUser.getIdToken();
          const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/user/me`, {
            headers: { 'Authorization': `Bearer ${idToken}` },
          });
          if (response.ok) {
            const userData = await response.json();
            if (userData.qrCodeURL) {
              setQrCodePreview(userData.qrCodeURL);
            }
          }
        } catch (error) {
          console.error('Could not fetch user details:', error);
        }
      } else {
        navigate('/');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [auth, navigate]);

  const handleFileChange = (e, setFile, setPreview) => {
    const file = e.target.files[0];
    if (file) {
      setFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!profilePictureFile && !qrCodeFile) {
      alert('Please select an image to upload.');
      return;
    }

    setIsUploading(true);

    try {
      if (profilePictureFile) {
        await handleProfilePictureUpload();
      }
      if (qrCodeFile) {
        await handleQrCodeUpload();
      }
      alert('Profile updated successfully! The page will now reload to reflect the changes.');
      window.location.reload();
    } catch (error) {
      // The helper functions will alert the user.
      console.error('An error occurred during the upload process:', error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleProfilePictureUpload = async () => {
    if (!user) {
      throw new Error('You must be logged in to upload a profile picture.');
    }

    try {
      const idToken = await user.getIdToken();
      const formData = new FormData();
      formData.append('profilePicture', profilePictureFile);

      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/user/profile-picture`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${idToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to upload profile picture.');
      }
    } catch (error) {
      console.error('Error uploading profile picture:', error);
      alert(`Upload failed: ${error.message}`);
      throw error; // Re-throw to be caught by handleSubmit
    }
  };

  const handleQrCodeUpload = async () => {
    if (!user) {
      throw new Error('You must be logged in to upload a QR code.');
    }

    try {
      const idToken = await user.getIdToken();
      const formData = new FormData();
      formData.append('qrCode', qrCodeFile);

      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/user/qr-code`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${idToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to upload QR code.');
      }

      setQrCodeFile(null); // Clear the file input after successful upload
    } catch (error) {
      console.error('Error uploading QR code:', error);
      alert(`Upload failed: ${error.message}`);
      throw error; // Re-throw to be caught by handleSubmit
    }
  };

  if (loading) {
    return (
      <div className={styles.loadingContainer}>
        <div className={styles.spinner}></div>
      </div>
    );
  }

  if (!user) {
    // This case should ideally be handled by the auth listener redirecting.
    return <div>User not found. Please log in again.</div>;
  }

  return (
    <div className={styles.profileContainer}>
        <h2>My Profile</h2>
        <div className={styles.profileDetails}>
          <p><strong>Display Name:</strong> {user.displayName || 'Not set'}</p>
          <p><strong>Email:</strong> {user.email}</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className={styles.uploadForm}>
            <div className={styles.formGroup}>
              <label htmlFor="profilePicture">Profile Picture</label>
              <div className={styles.imagePreview}>
                <img src={profilePicturePreview || 'https://via.placeholder.com/150'} alt="Profile Preview" />
              </div>
              <input
                type="file"
                id="profilePicture"
                accept="image/*"
                onChange={(e) => handleFileChange(e, setProfilePictureFile, setProfilePicturePreview)}
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="qrCode">Payment QR Code</label>
              <div className={styles.imagePreview}>
                <img src={qrCodePreview || 'https://via.placeholder.com/150'} alt="QR Code Preview" />
              </div>
              <input
                type="file"
                id="qrCode"
                accept="image/*"
                onChange={(e) => handleFileChange(e, setQrCodeFile, setQrCodePreview)}
              />
            </div>
            <button type="submit" className={styles.saveButton} disabled={isUploading}>
              {isUploading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
    </div>
  );
};

export default ProfilePage;