import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Dimensions,
  SafeAreaView,
  FlatList,
  Alert,
  ActivityIndicator,
} from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system';

const { width, height } = Dimensions.get('window');
const PHOTO_SIZE = (width - 70) / 2;

interface PhotoGalleryProps {
  photos: string[];
}

export const PhotoGallery: React.FC<PhotoGalleryProps> = ({ photos }) => {
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [downloading, setDownloading] = useState(false);

  if (photos.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>📷</Text>
        <Text style={styles.emptyText}>No photos yet</Text>
        <Text style={styles.emptySubtext}>Photos will appear here as they're added</Text>
      </View>
    );
  }

  const openPhoto = (photo: string, index: number) => {
    setSelectedPhoto(photo);
    setSelectedIndex(index);
  };

  const closePhoto = () => {
    setSelectedPhoto(null);
  };

  const goToNext = () => {
    if (selectedIndex < photos.length - 1) {
      const nextIndex = selectedIndex + 1;
      setSelectedIndex(nextIndex);
      setSelectedPhoto(photos[nextIndex]);
    }
  };

  const goToPrevious = () => {
    if (selectedIndex > 0) {
      const prevIndex = selectedIndex - 1;
      setSelectedIndex(prevIndex);
      setSelectedPhoto(photos[prevIndex]);
    }
  };

  const downloadPhoto = async () => {
    if (!selectedPhoto) return;

    try {
      setDownloading(true);

      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Please allow access to your photo library to save photos.',
          [{ text: 'OK' }]
        );
        setDownloading(false);
        return;
      }

      const filename = `arctic-roofing-${Date.now()}.jpg`;
      const fileUri = FileSystem.documentDirectory + filename;

      console.log('📥 Downloading photo:', selectedPhoto);
      
      const response = await fetch(selectedPhoto);
      const blob = await response.blob();
      const reader = new FileReader();
      
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        await FileSystem.writeAsStringAsync(fileUri, base64data.split(',')[1], {
          encoding: FileSystem.EncodingType.Base64,
        });

        const asset = await MediaLibrary.createAssetAsync(fileUri);
        
        try {
          await MediaLibrary.createAlbumAsync('Arctic Roofing', asset, false);
        } catch (e) {
          const album = await MediaLibrary.getAlbumAsync('Arctic Roofing');
          if (album) {
            await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
          }
        }

        console.log('✅ Photo saved successfully');
        Alert.alert(
          'Photo Saved! ✅',
          'Photo has been saved to your photo library.',
          [{ text: 'OK' }]
        );
        setDownloading(false);
      };
      
      reader.readAsDataURL(blob);
    } catch (error) {
      console.error('❌ Error saving photo:', error);
      Alert.alert(
        'Error',
        'Failed to save photo. Please try again.',
        [{ text: 'OK' }]
      );
      setDownloading(false);
    }
  };

  const downloadAllPhotos = async () => {
    Alert.alert(
      'Download All Photos?',
      `Download all ${photos.length} photos to your photo library?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Download',
          onPress: async () => {
            try {
              setDownloading(true);

              const { status } = await MediaLibrary.requestPermissionsAsync();
              if (status !== 'granted') {
                Alert.alert(
                  'Permission Required',
                  'Please allow access to your photo library to save photos.',
                  [{ text: 'OK' }]
                );
                setDownloading(false);
                return;
              }

              let successCount = 0;
              for (let i = 0; i < photos.length; i++) {
                try {
                  const filename = `arctic-roofing-${Date.now()}-${i}.jpg`;
                  const fileUri = FileSystem.documentDirectory + filename;
                  
                  const response = await fetch(photos[i]);
                  const blob = await response.blob();
                  
                  await new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onloadend = async () => {
                      const base64data = reader.result as string;
                      await FileSystem.writeAsStringAsync(fileUri, base64data.split(',')[1], {
                        encoding: FileSystem.EncodingType.Base64,
                      });

                      const asset = await MediaLibrary.createAssetAsync(fileUri);
                      
                      if (i === 0) {
                        try {
                          await MediaLibrary.createAlbumAsync('Arctic Roofing', asset, false);
                        } catch (e) {
                          const album = await MediaLibrary.getAlbumAsync('Arctic Roofing');
                          if (album) {
                            await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
                          }
                        }
                      } else {
                        const album = await MediaLibrary.getAlbumAsync('Arctic Roofing');
                        if (album) {
                          await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
                        }
                      }
                      
                      successCount++;
                      resolve(true);
                    };
                    reader.readAsDataURL(blob);
                  });
                } catch (err) {
                  console.error('Error downloading photo:', err);
                }
              }

              Alert.alert(
                'Download Complete! ✅',
                `${successCount} of ${photos.length} photos saved to your photo library.`,
                [{ text: 'OK' }]
              );
            } catch (error) {
              console.error('Error downloading photos:', error);
              Alert.alert('Error', 'Failed to download photos. Please try again.');
            } finally {
              setDownloading(false);
            }
          },
        },
      ]
    );
  };

  const renderPhoto = ({ item, index }: { item: string; index: number }) => (
    <TouchableOpacity
      onPress={() => openPhoto(item, index)}
      style={styles.photoContainer}
      activeOpacity={0.8}
    >
      <Image source={{ uri: item }} style={styles.photo} />
      <View style={styles.photoOverlay}>
        <Text style={styles.photoNumber}>{index + 1}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <>
      {photos.length > 1 && (
        <TouchableOpacity
          style={styles.downloadAllButton}
          onPress={downloadAllPhotos}
          disabled={downloading}
        >
          {downloading ? (
            <ActivityIndicator color="#000" size="small" />
          ) : (
            <>
              <Text style={styles.downloadAllIcon}>📥</Text>
              <Text style={styles.downloadAllText}>Download All ({photos.length})</Text>
            </>
          )}
        </TouchableOpacity>
      )}

      <FlatList
        data={photos}
        renderItem={renderPhoto}
        keyExtractor={(item, index) => index.toString()}
        numColumns={2}
        scrollEnabled={false}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.gridContainer}
      />

      <Modal
        visible={!!selectedPhoto}
        transparent
        animationType="fade"
        onRequestClose={closePhoto}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalCounter}>
              {selectedIndex + 1} / {photos.length}
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={downloadPhoto}
                style={styles.downloadButton}
                disabled={downloading}
              >
                {downloading ? (
                  <ActivityIndicator color="#000" size="small" />
                ) : (
                  <Text style={styles.downloadButtonText}>📥</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={closePhoto} style={styles.closeButton}>
                <Text style={styles.closeButtonText}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.imageContainer}>
            {selectedIndex > 0 && (
              <TouchableOpacity
                onPress={goToPrevious}
                style={[styles.navButton, styles.navButtonLeft]}
              >
                <Text style={styles.navButtonText}>‹</Text>
              </TouchableOpacity>
            )}

            <Image
              source={{ uri: selectedPhoto || '' }}
              style={styles.fullImage}
              resizeMode="contain"
            />

            {selectedIndex < photos.length - 1 && (
              <TouchableOpacity
                onPress={goToNext}
                style={[styles.navButton, styles.navButtonRight]}
              >
                <Text style={styles.navButtonText}>›</Text>
              </TouchableOpacity>
            )}
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  downloadAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#96D7FE',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    marginBottom: 16,
    gap: 8,
  },
  downloadAllIcon: {
    fontSize: 20,
  },
  downloadAllText: {
    color: '#000',
    fontSize: 16,
    fontWeight: 'bold',
  },
  gridContainer: {
    paddingVertical: 10,
  },
  row: {
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  photoContainer: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#333',
    position: 'relative',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  photoOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  photoNumber: {
    color: '#96D7FE',
    fontSize: 12,
    fontWeight: 'bold',
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  emptySubtext: {
    color: '#666',
    fontSize: 14,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  modalCounter: {
    color: '#96D7FE',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  downloadButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#96D7FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  downloadButtonText: {
    fontSize: 20,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#96D7FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#000',
    fontSize: 24,
    fontWeight: 'bold',
  },
  imageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: width,
    height: height * 0.8,
  },
  navButton: {
    position: 'absolute',
    top: '50%',
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(150, 215, 254, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: -25,
  },
  navButtonLeft: {
    left: 20,
  },
  navButtonRight: {
    right: 20,
  },
  navButtonText: {
    color: '#000',
    fontSize: 36,
    fontWeight: 'bold',
  },
});
