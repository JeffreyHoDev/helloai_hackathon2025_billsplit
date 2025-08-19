import React, { useState, useEffect } from 'react';
import { getAuth, onAuthStateChanged, signOut } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import styles from './Header.module.scss';
import FriendManagementModal from '../FriendManagementModal';

const Header = () => {
  const auth = getAuth();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showFriendModal, setShowFriendModal] = useState(false);
  const [friendRequestCount, setFriendRequestCount] = useState(0); // New state

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        // Fetch friend request count when user logs in
        fetchFriendRequestCount(currentUser);
      } else {
        setFriendRequestCount(0); // Reset on logout
      }
    });
    return () => unsubscribe();
  }, [auth]);

  const fetchFriendRequestCount = async (currentUser) => {
    try {
      const idToken = await currentUser.getIdToken();
      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/friends/requests`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (response.ok) {
        const requests = await response.json();
        setFriendRequestCount(requests.length);
      }
    } catch (error) {
      console.error('Failed to fetch friend request count:', error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/');
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const handleNavigateToUpload = () => {
    navigate('/upload');
  };

  const handleNavigateToDashboard = () => {
    navigate('/dashboard');
  };

  const handleNavigateToProfile = () => {
    navigate('/profile');
  };

  const handleOpenFriendModal = () => {
    setShowFriendModal(true);
  };

  const handleCloseFriendModal = () => {
    setShowFriendModal(false);
    // Refetch count after closing the modal to update the badge
    if (user) {
      fetchFriendRequestCount(user);
    }
  };

  return (
    <header className={styles.header}>
      <h1 className={styles.headerTitle} onClick={handleNavigateToDashboard}>BillSplit (GoDutch)</h1>
      <div className={styles.headerActions}>
        <button className={styles.friendButton} onClick={handleOpenFriendModal}>
          Friends
          {friendRequestCount > 0 && (
            <span className={styles.notificationBadge}>{friendRequestCount}</span>
          )}
        </button>
        <button className={styles.uploadButton} onClick={handleNavigateToUpload}>Upload Receipt</button>
        {user && (
          <div className={styles.userProfile} onClick={() => setShowDropdown(!showDropdown)}>
            <img
              src={user.photoURL || 'https://via.placeholder.com/40'}
              alt="Profile"
              className={styles.profilePicture}
            />
            <span className={styles.userName}>{user.displayName || user.email}</span>
            {showDropdown && (
              <div className={styles.dropdownMenu}>
                <button onClick={handleNavigateToProfile} className={styles.dropdownItem}>
                  Profile
                </button>
                <button onClick={handleLogout} className={styles.dropdownItem}>
                  Logout
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      {showFriendModal && <FriendManagementModal onClose={handleCloseFriendModal} />}
    </header>
  );
};

export default Header;
