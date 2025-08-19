import React from 'react';
import styles from './ImageModal.module.scss';

const ImageModal = ({ imageUrl, onClose }) => {
  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}> {/* Prevent clicks inside from closing */}
        <button className={styles.closeButton} onClick={onClose}>&times;</button>
        <img src={imageUrl} alt="Enlarged Receipt" className={styles.enlargedImage} />
      </div>
    </div>
  );
};

export default ImageModal;