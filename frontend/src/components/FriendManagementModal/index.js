import React, { useState, useEffect, useCallback } from 'react';
import { getAuth } from 'firebase/auth';
import styles from './FriendManagementModal.module.scss';

const FriendManagementModal = ({ onClose }) => {
  const auth = getAuth();
  const [activeTab, setActiveTab] = useState('friends'); // 'friends', 'search', 'requests'
  const [friends, setFriends] = useState([]);
  const [friendRequests, setFriendRequests] = useState([]);
  const [outgoingPendingRequests, setOutgoingPendingRequests] = useState([]); // New state for outgoing requests
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false); // For general loading like initial fetch, accept/reject
  const [searchLoading, setSearchLoading] = useState(false); // For search-specific loading
  const [error, setError] = useState(null);

  const fetchFriendsData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error('User not authenticated.');
      }
      const idToken = await user.getIdToken();

      // Fetch friends
      const friendsResponse = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/friends`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!friendsResponse.ok) throw new Error('Failed to fetch friends.');
      const friendsData = await friendsResponse.json();
      setFriends(friendsData);

      // Fetch friend requests
      const requestsResponse = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/friends/requests`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!requestsResponse.ok) throw new Error('Failed to fetch friend requests.');
      const requestsData = await requestsResponse.json();
      setFriendRequests(requestsData);

      // Fetch outgoing pending friend requests
      const outgoingRequestsResponse = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/friends/outgoing-requests`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!outgoingRequestsResponse.ok) throw new Error('Failed to fetch outgoing friend requests.');
      const outgoingRequestsData = await outgoingRequestsResponse.json();
      setOutgoingPendingRequests(outgoingRequestsData.map(req => req.targetUid)); // Store only target UIDs

    } catch (err) {
      console.error('Error fetching friends data:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    fetchFriendsData();
  }, [fetchFriendsData]);

  const handleSearch = async () => {
    console.log('handleSearch triggered. Current searchTerm:', searchTerm); // Debug log
    if (!searchTerm.trim()) {
      setSearchResults([]);
      console.log('Search term is empty, not performing search.'); // Debug log
      return;
    }
    setSearchLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/users/search?query=${encodeURIComponent(searchTerm)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      console.log('Search API response status:', response.status); // Debug log
      if (!response.ok) {
        const errorData = await response.json(); // Assuming backend sends JSON errors
        throw new Error(errorData.message || 'Failed to search users.');
      }
      const data = await response.json();
      console.log('Search API response data:', data); // Debug log
      setSearchResults(data);
    } catch (err) {
      console.error('Error searching users:', err);
      setError(err.message);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleAddFriend = async (targetUid) => {
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/friends/add`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ targetUid }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to send friend request.');
      }
      alert('Friend request sent!');
      // setSearchTerm(''); // Keep search term
      // setSearchResults([]); // Keep search results
      fetchFriendsData(); // Refresh lists including outgoing pending requests
    } catch (err) {
      console.error('Error adding friend:', err);
      setError(err.message);
    }
  };

  const handleAcceptFriend = async (friendshipId) => {
    console.log('Attempting to accept friendship with ID:', friendshipId); // Debug log
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/friends/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ friendshipId }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to accept friend request.');
      }
      alert('Friend request accepted!');
      fetchFriendsData(); // Refresh lists
    } catch (err) {
      console.error('Error accepting friend:', err);
      setError(err.message);
    }
  };

  const handleRejectFriend = async (friendshipId) => {
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/friends/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ friendshipId }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to reject friend request.');
      }
      alert('Friend request rejected!');
      fetchFriendsData(); // Refresh lists
    } catch (err) {
      console.error('Error rejecting friend:', err);
      setError(err.message);
    }
  };

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <button className={styles.closeButton} onClick={onClose}>&times;</button>
        <h2 className={styles.modalTitle}>Friend Management</h2>

        <div className={styles.tabs}>
          <button
            className={`${styles.tabButton} ${activeTab === 'friends' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('friends')}
          >
            Your Friends
          </button>
          <button
            className={`${styles.tabButton} ${activeTab === 'search' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('search')}
          >
            Search Users
          </button>
          <button
            className={`${styles.tabButton} ${activeTab === 'requests' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('requests')}
          >
            Friend Requests
            {friendRequests.length > 0 && (
              <span className={styles.requestBadge}>{friendRequests.length}</span>
            )}
          </button>
        </div>

        {activeTab === 'friends' && (
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Your Friends</h3>
            {error && <p className={styles.errorMessage}>{error}</p>}
            {loading && <div className={styles.spinner}></div>}
            {friends.length === 0 && !loading && <p className={styles.noItems}>No friends yet.</p>}
            <ul className={styles.userList}>
              {friends.map((friend) => (
                <li key={friend.uid} className={styles.userItem}>
                  <div className={styles.userInfo}>
                    <img
                      src={friend.photoURL || 'https://via.placeholder.com/30'} // Display photoURL
                      alt="Profile"
                      className={styles.userProfilePicture} // Add a class for styling
                    />
                    <span className={styles.userName}>{friend.displayName || friend.username}</span>
                    {friend.email && <span className={styles.userEmail}> ({friend.email})</span>}
                  </div>
                  {/* Add options like "Remove Friend" later */}
                </li>
              ))}
            </ul>
          </div>
        )}

        {activeTab === 'search' && (
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Search Users</h3>
            {error && <p className={styles.errorMessage}>{error}</p>}
            <div className={styles.searchContainer}>
              <input
                type="text"
                placeholder="Search by email or username"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={styles.searchInput}
              />
              <button onClick={handleSearch} className={styles.actionButton} disabled={loading || searchLoading}>Search</button>
            </div>
            {searchLoading ? (
              <div className={styles.spinner}></div>
            ) : (
              <ul className={styles.userList}>
                {searchResults.map((user) => {
                  const isPending = outgoingPendingRequests.includes(user.uid);
                  return (
                    <li key={user.uid} className={styles.userItem}>
                      <div className={styles.userInfo}>
                        <img
                          src={user.photoURL || 'https://via.placeholder.com/30'} // Display photoURL
                          alt="Profile"
                          className={styles.userProfilePicture} // Add a class for styling
                        />
                        <span className={styles.userName}>{user.displayName || user.username}</span>
                        {user.email && <span className={styles.userEmail}> ({user.email})</span>}
                      </div>
                      {isPending ? (
                        <button
                          className={`${styles.actionButton} ${styles.pendingButton}`}
                          disabled
                        >
                          Pending
                        </button>
                      ) : (
                        <button
                          onClick={() => handleAddFriend(user.uid)}
                          className={styles.actionButton}
                          disabled={loading}
                        >
                          Add Friend
                        </button>
                      )}
                    </li>
                  );
                })}
                {searchResults.length === 0 && searchTerm.trim() && !loading && <p className={styles.noItems}>No users found.</p>}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'requests' && (
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Friend Requests</h3>
            {error && <p className={styles.errorMessage}>{error}</p>}
            {loading && <div className={styles.spinner}></div>}
            {friendRequests.length === 0 && !loading && <p className={styles.noItems}>No pending friend requests.</p>}
            <ul className={styles.userList}>
              {friendRequests.map((request) => (
                <li key={request.id} className={styles.userItem}> {/* Use request.id for key */}
                  <div className={styles.userInfo}>
                    <img
                      src={request.photoURL || 'https://via.placeholder.com/30'} // Display photoURL
                      alt="Profile"
                      className={styles.userProfilePicture} // Add a class for styling
                    />
                    <span className={styles.userName}>{request.displayName || request.username}</span>
                    {request.email && <span className={styles.userEmail}> ({request.email})</span>}
                  </div>
                  <div className={styles.requestActions}> {/* New div with class for styling */}
                    <button
                      onClick={() => handleAcceptFriend(request.id)}
                      className={`${styles.actionButton} ${styles.acceptButton}`}
                      disabled={loading}
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => handleRejectFriend(request.id)}
                      className={`${styles.actionButton} ${styles.rejectButton}`}
                      disabled={loading}
                    >
                      Reject
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default FriendManagementModal;