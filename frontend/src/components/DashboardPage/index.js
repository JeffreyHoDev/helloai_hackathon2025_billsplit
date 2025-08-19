import React, { useState, useEffect } from 'react';
import { getAuth, signOut } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import styles from './DashboardPage.module.scss';
import FriendManagementModal from '../FriendManagementModal';

const DashboardPage = () => {
  const auth = getAuth();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showFriendModal, setShowFriendModal] = useState(false);
  const [receipts, setReceipts] = useState([]);
  const [loadingReceipts, setLoadingReceipts] = useState(true);
  const [receiptsError, setReceiptsError] = useState(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((currentUser) => {
      if (currentUser) {
        setUser(currentUser);
      } else {
        navigate('/');
      }
    });
    return () => unsubscribe();
  }, [navigate, auth]);

  useEffect(() => {
    const fetchReceipts = async () => {
      if (!user) return;

      setLoadingReceipts(true);
      setReceiptsError(null);
      try {
        const idToken = await user.getIdToken();
        const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/receipts`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!response.ok) {
          throw new Error('Failed to fetch receipts.');
        }
        const data = await response.json();
        setReceipts(data.receipts);
      } catch (err) {
        console.error('Error fetching receipts:', err);
        setReceiptsError(err.message);
      } finally {
        setLoadingReceipts(false);
      }
    };

    fetchReceipts();
  }, [user]); // Re-fetch when user changes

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

  const handleClickReceipt = (receiptId) => {
    navigate(`/receipts/${receiptId}`);
  };

  if (!user) {
    return <div>Loading dashboard...</div>;
  }

  return (
    <div className={styles.dashboardContainer}>
      <main className={styles.mainContent}>
        <h2>My Receipts</h2>
        {loadingReceipts && <p>Loading receipts...</p>}
        {receiptsError && <p className={styles.errorMessage}>Error: {receiptsError}</p>}
        {!loadingReceipts && receipts.length === 0 && <p>No receipts found. Upload one!</p>}
        <div className={styles.receiptGrid}>
          {receipts.map((receipt) => (
            <div key={receipt.id} className={styles.receiptCard} onClick={() => handleClickReceipt(receipt.id)}>
              <img src={receipt.imageUrls && receipt.imageUrls.length > 0 ? `${process.env.REACT_APP_BACKEND_HOST}/api/receipt-images/${receipt.owner}/${receipt.imageUrls[0].split('/').pop()}` : 'https://via.placeholder.com/180x180?text=No+Image'} alt={receipt.receiptTitle} className={styles.receiptImage} />
              <div className={styles.cardContent}>
                <h3 className={styles.cardTitle}>{receipt.receiptTitle}</h3>
                <p className={styles.cardDetail}>Total Items: {receipt.items.length}</p>
                <p className={styles.cardDetail}>Tax: ${(receipt.tax || 0).toFixed(2)}</p>
                <p className={styles.cardDetail}>Service Charge: ${(receipt.serviceCharge || 0).toFixed(2)}</p>
                <div className={styles.cardFooter}>
                  <span>Created: {new Date(receipt.createdDate._seconds * 1000).toLocaleDateString()}</span>
                  <span>By: {receipt.uploadedBy}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>

      {showFriendModal && <FriendManagementModal onClose={() => setShowFriendModal(false)} />}
    </div>
  );
};

export default DashboardPage;