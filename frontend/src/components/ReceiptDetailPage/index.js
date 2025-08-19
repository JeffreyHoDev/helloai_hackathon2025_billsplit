import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getAuth } from 'firebase/auth';
import styles from './ReceiptDetailPage.module.scss';
import ImageModal from '../ImageModal'; // Import ImageModal

const ReceiptDetailPage = () => {
  const { receiptId } = useParams();
  const navigate = useNavigate();
  const auth = getAuth();
  const [user, setUser] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]); // New state for selected items
  const [currentImageIndex, setCurrentImageIndex] = useState(0); // New state for current image index
  const [showImageModal, setShowImageModal] = useState(false); // New state for image modal
  const [modalImageUrl, setModalImageUrl] = useState(''); // New state for the modal's image URL
  const [editingItemIndex, setEditingItemIndex] = useState(null); // State for item being edited
  const [editedItemName, setEditedItemName] = useState('');
  const [editedItemPrice, setEditedItemPrice] = useState('');
  const [newParticipantName, setNewParticipantName] = useState('');
  const [friends, setFriends] = useState([]);
  const [filteredFriends, setFilteredFriends] = useState([]);
  const [selectedFriendUid, setSelectedFriendUid] = useState(null); // To store the UID of the selected friend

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

  const fetchReceiptDetails = useCallback(async () => {
    if (!user) return;

    setLoading(true);
    setError(null);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/receipts/${receiptId}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!response.ok) {
        throw new Error('Failed to fetch receipt details.');
      }
      const data = await response.json();
      // Ensure each item has a claimedBy property
      const processedReceipt = {
        ...data.receipt,
        items: data.receipt.items.map(item => ({
          ...item,
          status: item.status || null, // 'pending', 'confirmed'
          requestedBy: item.requestedBy || null, // UID of user who requested payment
          claimedBy: item.claimedBy || null, // Still keep claimedBy for now, might be repurposed or removed later
        })),
      };
      setReceipt(processedReceipt);
      setCurrentImageIndex(0); // Reset image index when new receipt is loaded
    } catch (err) {
      console.error('Error fetching receipt details:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user, receiptId]);

  useEffect(() => {
    fetchReceiptDetails();
  }, [fetchReceiptDetails]);

  useEffect(() => {
    const fetchFriends = async () => {
      if (!user) return;
      try {
        const idToken = await user.getIdToken();
        const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/friends`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!response.ok) {
          throw new Error('Failed to fetch friends.');
        }
        const data = await response.json();
        setFriends(data);
      } catch (err) {
        console.error('Error fetching friends:', err);
        setError(err.message);
      }
    };
    fetchFriends();
  }, [user]); // Fetch friends when user changes

  const handleItemSelection = async (itemIndex) => {
    if (!user || !receipt) return;

    const item = receipt.items[itemIndex];
    const isCurrentlySelected = selectedItems.includes(itemIndex);

    setSelectedItems((prevSelectedItems) =>
      isCurrentlySelected
        ? prevSelectedItems.filter((id) => id !== itemIndex)
        : [...prevSelectedItems, itemIndex]
    );
  };

  const handleEditItem = (itemIndex) => {
    setEditingItemIndex(itemIndex);
    setEditedItemName(receipt.items[itemIndex].name);
    setEditedItemPrice(receipt.items[itemIndex].price.toFixed(2));
  };

  const handleConfirmEdit = async () => {
    if (!user || !receipt || editingItemIndex === null) return;

    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/receipts/${receiptId}/items/${editingItemIndex}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ name: editedItemName, price: parseFloat(editedItemPrice) }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update item.');
      }

      alert('Item updated successfully!');
      setEditingItemIndex(null);
      setEditedItemName('');
      setEditedItemPrice('');
      fetchReceiptDetails(); // Re-fetch to get updated data
    } catch (err) {
      console.error('Error confirming edit:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelEdit = () => {
    setEditingItemIndex(null);
    setEditedItemName('');
    setEditedItemPrice('');
  };

  const handleSubmitSelectedItems = async () => {
    if (!user || !receipt || selectedItems.length === 0) return;

    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/receipts/${receiptId}/items/request-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ itemIndices: selectedItems, requestingUserUid: user.uid }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to submit selected items.');
      }

      alert('Selected items submitted for confirmation!');
      setSelectedItems([]); // Clear selected items after submission
      fetchReceiptDetails(); // Re-fetch to get updated data with new statuses
    } catch (err) {
      console.error('Error submitting selected items:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPayment = async (itemIndex) => {
    if (!user || !receipt || !isOwner) return; // Only owner can confirm

    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/receipts/${receiptId}/items/${itemIndex}/confirm-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to confirm payment.');
      }

      alert('Payment confirmed successfully!');
      fetchReceiptDetails(); // Re-fetch to get updated data
    } catch (err) {
      console.error('Error confirming payment:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddParticipant = async () => {
    if (!user || !receipt || !selectedFriendUid) { // Changed condition
      alert('Please select a valid friend from the suggestions.'); // Added alert
      return;
    }

    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/receipts/${receiptId}/participants`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ participantUid: selectedFriendUid }), // Changed body
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to add participant.');
      }

      alert('Participant added successfully!');
      setNewParticipantName('');
      setSelectedFriendUid(null); // Clear selected friend after adding
      fetchReceiptDetails(); // Re-fetch to get updated data
    } catch (err) {
      console.error('Error adding participant:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveParticipant = async (participantUid) => {
    if (!user || !receipt || !participantUid) return;

    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/receipts/${receiptId}/participants/${participantUid}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${idToken}`,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to remove participant.');
      }

      alert('Participant removed successfully!');
      fetchReceiptDetails(); // Re-fetch to get updated data
    } catch (err) {
      console.error('Error removing participant:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelRequest = async (itemIndex) => {
    if (!user || !receipt) return;

    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/receipts/${receiptId}/items/${itemIndex}/cancel-request`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${idToken}`,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to cancel request.');
      }

      alert('Request cancelled successfully!');
      fetchReceiptDetails(); // Re-fetch to get updated data
    } catch (err) {
      console.error('Error cancelling request:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleNextImage = () => {
    setCurrentImageIndex((prevIndex) =>
      (prevIndex + 1) % receipt.imageUrls.length
    );
  };

  const handlePrevImage = () => {
    setCurrentImageIndex((prevIndex) =>
      (prevIndex - 1 + receipt.imageUrls.length) % receipt.imageUrls.length
    );
  };

  const handleImageClick = (url) => {
    setModalImageUrl(url);
    setShowImageModal(true);
  };

  if (loading) {
    return <div className={styles.container}>Loading receipt details...</div>;
  }

  if (error) {
    return <div className={styles.container}><p className={styles.errorMessage}>Error: {error}</p></div>;
  }

  if (!receipt) {
    return <div className={styles.container}><p className={styles.noReceiptMessage}>Receipt not found.</p></div>;
  }

  const isOwner = user && receipt.owner === user.uid;

  const totalSelectedAmount = selectedItems.reduce((total, index) => {
    return total + receipt.items[index].price;
  }, 0);

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>{receipt.receiptTitle}</h2>
      <div className={styles.receiptContent}>
        <div className={styles.imageSection}>
          {receipt.imageUrls && receipt.imageUrls.length > 0 && (
            <>
              <h4>Receipt Images</h4>
              <div className={styles.imageCarousel}>
                {receipt.imageUrls.length > 1 && (
                  <button onClick={handlePrevImage} className={`${styles.carouselButton} ${styles.left}`}>&lt;</button>
                )}
                <img
                  src={`${process.env.REACT_APP_BACKEND_HOST}/api/receipt-images/${receipt.owner}/${receipt.imageUrls[currentImageIndex].split('/').pop()}`}
                  alt="Receipt"
                  className={styles.receiptImage}
                  onClick={() => handleImageClick(`${process.env.REACT_APP_BACKEND_HOST}/api/receipt-images/${receipt.owner}/${receipt.imageUrls[currentImageIndex].split('/').pop()}`)}
                />
                {receipt.imageUrls.length > 1 && (
                  <button onClick={handleNextImage} className={`${styles.carouselButton} ${styles.right}`}>&gt;</button>
                )}
              </div>
            </>
          )}
          {receipt.ownerInfo.qrCodeURL && (
            <div className={styles.qrCodeSection}>
              <h4>Owner's Payment QR Code</h4>
              <img
                src={receipt.ownerInfo.qrCodeURL}
                alt="Owner's Payment QR Code"
                className={styles.qrCodeImage}
                onClick={() => handleImageClick(receipt.ownerInfo.qrCodeURL)}
              />
            </div>
          )}
        </div>

        <div className={styles.detailsSection}>
          <p>Owner: {receipt.ownerInfo.displayName}</p>
          <p>Created: {new Date(receipt.createdDate._seconds * 1000).toLocaleDateString()}</p>

          <h3>Items</h3>
          <ul className={styles.itemList}>
            {receipt.items.map((item, index) => {
              const isEditing = editingItemIndex === index;
              // const isClaimed = !!item.claimedBy; // No longer using this directly for disabling
              // const claimedByParticipant = isClaimed ? receipt.participants.find(p => p.uid === item.claimedBy) : null; // No longer using this directly

              const isPending = item.status === 'pending';
              const isConfirmed = item.status === 'confirmed';
              const claimingParticipant = (isPending || isConfirmed) ? receipt.participants.find(p => p.uid === item.requestedBy) : null;
              const isRequestedByCurrentUser = isPending && item.requestedBy === user.uid;

              return (
                <li key={index} className={`${styles.item} ${isPending ? styles.itemPending : ''} ${isConfirmed ? styles.itemConfirmed : ''}`}>
                  <div className={styles.itemDetails}>
                    {isEditing ? (
                      <>
                        <input
                          type="text"
                          value={editedItemName}
                          onChange={(e) => setEditedItemName(e.target.value)}
                          className={styles.editInput}
                        />
                        <input
                          type="number"
                          step="0.01"
                          value={editedItemPrice}
                          onChange={(e) => setEditedItemPrice(e.target.value)}
                          className={styles.editInput}
                        />
                      </>
                    ) : (
                      <>
                        <input
                            type="checkbox"
                            checked={selectedItems.includes(index)}
                            onChange={() => handleItemSelection(index)}
                            className={styles.itemCheckbox}
                            disabled={isPending || isConfirmed} // Disable if pending or confirmed
                          />
                        <span>{item.name}: ${item.price.toFixed(2)}</span>
                      </>
                    )}
                  </div>
                  <div className={styles.itemActions}>
                    {claimingParticipant && (
                      <div className={styles.claimedByInfo}>
                        <img
                          src={claimingParticipant.photoURL || 'https://via.placeholder.com/24'}
                          alt={claimingParticipant.displayName}
                          className={styles.claimedByPhoto}
                        />
                        <span className={styles.itemStatus}>
                          {isConfirmed ? 'Claimed by: ' : 'Pending: '}
                          {claimingParticipant.displayName}
                        </span>
                        {isRequestedByCurrentUser && (
                          <button onClick={() => handleCancelRequest(index)} className={styles.removeParticipantButton}>
                            &times;
                          </button>
                        )}
                      </div>
                    )}
                    {isOwner && isPending && ( // Owner can confirm any pending item
                      <button onClick={() => handleConfirmPayment(index)} className={styles.confirmPaymentButton}>Confirm Payment</button>
                    )}
                    {isOwner && !isPending && !isConfirmed && !isEditing && ( // Owner can edit unclaimed/unconfirmed items
                      <button onClick={() => handleEditItem(index)} className={styles.editButton}>✏️</button>
                    )}
                    {isEditing && (
                      <>
                        <button onClick={handleConfirmEdit} className={styles.confirmButton}>Confirm</button>
                        <button onClick={handleCancelEdit} className={styles.cancelButton}>Cancel</button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {selectedItems.length > 0 && (
            <button onClick={handleSubmitSelectedItems} className={styles.submitSelectedItemsButton}>
              Submit Selected Items
            </button>
          )}

          <h3>Participants</h3>
          <ul className={styles.participantList}>
            {receipt.participants.map((participant) => (
              <li key={participant.uid} className={styles.participant}>
                <div className={styles.participantDetails}>
                  <img
                    src={participant.photoURL || 'https://via.placeholder.com/40'}
                    alt={participant.displayName}
                    className={styles.participantPhoto}
                  />
                  <span className={styles.participantInfo}>
                    {participant.displayName} ({participant.email})
                  </span>
                </div>
                {isOwner && participant.uid !== user.uid && (
                  <button
                    onClick={() => handleRemoveParticipant(participant.uid)}
                    className={styles.removeParticipantButton}
                  >
                    X {/* Times icon for remove */}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {isOwner && (
            <div className={styles.addParticipantSection}>
              <input
                type="text"
                placeholder="Add participant by name"
                value={newParticipantName}
                onChange={(e) => {
                  const input = e.target.value;
                  setNewParticipantName(input);
                  setSelectedFriendUid(null); // Reset selected friend when typing
                  if (input.length > 0) {
                    setFilteredFriends(
                      friends.filter(friend =>
                        friend.displayName.toLowerCase().includes(input.toLowerCase())
                      )
                    );
                  } else {
                    setFilteredFriends([]);
                  }
                }}
                className={styles.addParticipantInput}
              />
              {filteredFriends.length > 0 && (
                <ul className={styles.friendSuggestions}>
                  {filteredFriends.map(friend => (
                    <li
                      key={friend.uid}
                      onClick={() => {
                        setNewParticipantName(friend.displayName);
                        setSelectedFriendUid(friend.uid);
                        setFilteredFriends([]); // Clear suggestions after selection
                      }}
                    >
                      {friend.displayName} ({friend.email})
                    </li>
                  ))}
                </ul>
              )}
              <button onClick={handleAddParticipant} className={styles.addParticipantButton}>Add</button>
            </div>
          )}

          <p>Tax: ${receipt.tax.toFixed(2)}</p>
          <p>Service Charge: ${receipt.serviceCharge.toFixed(2)}</p>

          {selectedItems.length > 0 && (
            <p className={styles.totalSelected}>Total for selected items: ${totalSelectedAmount.toFixed(2)}</p>
          )}
        </div>
      </div>

      {showImageModal && (
        <ImageModal
          imageUrl={modalImageUrl}
          onClose={() => setShowImageModal(false)}
        />
      )}
    </div>
  );
};




export default ReceiptDetailPage;