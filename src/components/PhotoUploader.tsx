import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { Camera, Image as ImageIcon, X } from 'lucide-react-native';
import { supabase } from '../services/supabase';

interface PhotoUploaderProps {
  projectId: string;
  existingPhotos?: string[];
  onPhotosUploaded?: () => void;
}

export const PhotoUploader: React.FC<PhotoUploaderProps> = ({ 
  projectId, 
  existingPhotos = [],
  onPhotosUploaded 
}) => {
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const requestPermissions = async () => {
    const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
    const { status: libraryStatus } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (cameraStatus !== 'granted' || libraryStatus !== 'granted') {
      Alert.alert('Permission Required', 'Please grant camera and photo library permissions');
      return false;
    }
    return true;
  };

  const takePhoto = async () => {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: true,
    });

    if (!result.canceled && result.assets[0]) {
      setSelectedPhotos([...selectedPhotos, result.assets[0].uri]);
    }
  };

  const pickPhotos = async () => {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsMultipleSelection: true,
      selectionLimit: 10,
    });

    if (!result.canceled) {
      const newPhotos = result.assets.map(asset => asset.uri);
      setSelectedPhotos([...selectedPhotos, ...newPhotos]);
    }
  };

  const removePhoto = (uri: string) => {
    setSelectedPhotos(selectedPhotos.filter(photo => photo !== uri));
  };

  const uploadPhotos = async () => {
    if (selectedPhotos.length === 0) {
      Alert.alert('No Photos', 'Please select photos to upload');
      return;
    }

    setUploading(true);

    try {
      console.log('📤 Uploading photos to Supabase Storage...');
      
      const uploadedUrls: string[] = [];

      // Upload each photo to Supabase Storage
      for (let i = 0; i < selectedPhotos.length; i++) {
        const photoUri = selectedPhotos[i];
        console.log(`📸 Uploading photo ${i + 1}/${selectedPhotos.length}`);

        // Get file extension
        const fileExt = photoUri.split('.').pop() || 'jpg';
        const fileName = `${Date.now()}-${i}.${fileExt}`;
        const filePath = `${projectId}/${fileName}`;

        // Read file as base64
        const base64 = await FileSystem.readAsStringAsync(photoUri, {
          encoding: FileSystem.EncodingType.Base64,
        });

        // Convert base64 to blob
        const byteCharacters = atob(base64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let j = 0; j < byteCharacters.length; j++) {
          byteNumbers[j] = byteCharacters.charCodeAt(j);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: `image/${fileExt}` });

        // Upload to Supabase Storage
        const { data, error } = await supabase.storage
          .from('project-photos')
          .upload(filePath, blob, {
            contentType: `image/${fileExt}`,
            upsert: false,
          });

        if (error) {
          console.error('Upload error:', error);
          throw error;
        }

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('project-photos')
          .getPublicUrl(filePath);

        uploadedUrls.push(urlData.publicUrl);
        console.log('✅ Photo uploaded:', urlData.publicUrl);
      }

      // Get current project photos
      const { data: project, error: fetchError } = await supabase
        .from('projects')
        .select('photos')
        .eq('id', projectId)
        .single();

      if (fetchError) throw fetchError;

      let currentPhotos = project.photos || [];
      if (typeof currentPhotos === 'string') {
        currentPhotos = JSON.parse(currentPhotos);
      }

      // Update project with new photos
      const updatedPhotos = [...currentPhotos, ...uploadedUrls];

      const { error: updateError } = await supabase
        .from('projects')
        .update({ photos: updatedPhotos })
        .eq('id', projectId);

      if (updateError) throw updateError;

      Alert.alert('Success!', `${selectedPhotos.length} photo${selectedPhotos.length > 1 ? 's' : ''} uploaded successfully!`);
      setSelectedPhotos([]);
      onPhotosUploaded?.();
    } catch (error: any) {
      console.error('❌ Upload error:', error);
      Alert.alert('Upload Failed', error.message || 'Failed to upload photos');
    } finally {
      setUploading(false);
    }
  };

  const deletePhoto = async (photoUrl: string) => {
    Alert.alert(
      'Delete Photo',
      'Are you sure you want to delete this photo?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              // Extract file path from URL
              const urlParts = photoUrl.split('/project-photos/');
              if (urlParts.length > 1) {
                const filePath = urlParts[1].split('?')[0];
                
                // Delete from storage
                const { error: storageError } = await supabase.storage
                  .from('project-photos')
                  .remove([filePath]);

                if (storageError) {
                  console.error('Storage delete error:', storageError);
                }
              }

              // Remove from database
              const updatedPhotos = existingPhotos.filter(p => p !== photoUrl);
              
              const { error } = await supabase
                .from('projects')
                .update({ photos: updatedPhotos })
                .eq('id', projectId);

              if (error) throw error;

              Alert.alert('Success', 'Photo deleted');
              onPhotosUploaded?.();
            } catch (error: any) {
              console.error('Delete error:', error);
              Alert.alert('Error', 'Failed to delete photo');
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.buttonRow}>
        <TouchableOpacity style={styles.actionButton} onPress={takePhoto}>
          <Camera size={24} color="#96D7FE" strokeWidth={2.5} />
          <Text style={styles.actionButtonText}>Take Photo</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton} onPress={pickPhotos}>
          <ImageIcon size={24} color="#96D7FE" strokeWidth={2.5} />
          <Text style={styles.actionButtonText}>Choose Photos</Text>
        </TouchableOpacity>
      </View>

      {selectedPhotos.length > 0 && (
        <>
          <ScrollView horizontal style={styles.photoPreview} showsHorizontalScrollIndicator={false}>
            {selectedPhotos.map((uri, index) => (
              <View key={index} style={styles.photoContainer}>
                <Image source={{ uri }} style={styles.photo} />
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => removePhoto(uri)}
                >
                  <X size={16} color="#fff" strokeWidth={3} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>

          <TouchableOpacity
            style={[styles.uploadButton, uploading && styles.uploadButtonDisabled]}
            onPress={uploadPhotos}
            disabled={uploading}
          >
            {uploading ? (
              <ActivityIndicator color="#000" />
            ) : (
              <Text style={styles.uploadButtonText}>
                Upload {selectedPhotos.length} Photo{selectedPhotos.length > 1 ? 's' : ''}
              </Text>
            )}
          </TouchableOpacity>
        </>
      )}

      {existingPhotos.length > 0 && (
        <View style={styles.existingPhotosSection}>
          <Text style={styles.sectionLabel}>Current Photos ({existingPhotos.length})</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {existingPhotos.map((uri, index) => (
              <View key={index} style={styles.photoContainer}>
                <Image source={{ uri }} style={styles.photo} />
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => deletePhoto(uri)}
                >
                  <X size={16} color="#fff" strokeWidth={3} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(150, 215, 254, 0.1)',
    borderWidth: 1,
    borderColor: '#96D7FE',
    borderRadius: 12,
    padding: 16,
  },
  actionButtonText: {
    color: '#96D7FE',
    fontSize: 14,
    fontWeight: '600',
  },
  photoPreview: {
    marginBottom: 16,
  },
  photoContainer: {
    position: 'relative',
    marginRight: 12,
  },
  photo: {
    width: 100,
    height: 100,
    borderRadius: 8,
  },
  removeButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  uploadButton: {
    backgroundColor: '#96D7FE',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  uploadButtonDisabled: {
    opacity: 0.6,
  },
  uploadButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: 'bold',
  },
  existingPhotosSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  sectionLabel: {
    color: '#96D7FE',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
  },
});