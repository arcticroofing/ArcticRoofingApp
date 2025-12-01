import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  TouchableWithoutFeedback,
  Keyboard,
  KeyboardAvoidingView,
  Alert,
  ActivityIndicator,
  Image,
  Modal,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../services/supabase';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system';
import {
  ArrowLeft,
  Save,
  Camera,
  Trash2,
  CheckCircle2,
  Circle,
  Megaphone,
} from 'lucide-react-native';

// Placeholder used when photo URL cannot be resolved
const PLACEHOLDER_IMAGE = 'https://via.placeholder.com/800x600?text=No+Image';

// IconNoPointer: attempts to set pointerEvents on the actual child element (useful for SVG icons).
// Falls back to wrapping with a View with pointerEvents="none".
const IconNoPointer = ({ children }: { children: React.ReactNode }) => {
  if (React.isValidElement(children)) {
    try {
      // clone element and set pointerEvents directly on it (some SVG components accept this)
      return React.cloneElement(children, { pointerEvents: 'none' } as any);
    } catch {
      // fallback to wrapper
    }
  }
  return <View pointerEvents="none">{children}</View>;
};

export const ProjectDetailScreen = ({ route, navigation }: any) => {
  const { projectId } = route.params;
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Edit states
  const [stages, setStages] = useState<any[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);

  // Update modal
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateDescription, setUpdateDescription] = useState('');
  const [updateSelectedUris, setUpdateSelectedUris] = useState<string[]>([]);
  const [updateUploading, setUpdateUploading] = useState(false);

  // touch target expansion
  const hit = { top: 10, left: 10, right: 10, bottom: 10 };

  useEffect(() => {
    loadProject();
    // cleanup on unmount: unsubscribe logic would go here if we kept channels
  }, []);

  // Attempt to resolve photo representations into usable http/data URIs.
  // Supports:
  // - http(s) URLs (returned as-is)
  // - data: URIs (returned as-is)
  // - objects with { url } or { path }
  // - plain storage path strings --> attempts to create public URL from a few likely buckets
  const resolvePhotoUrl = async (photo: any): Promise<string | null> => {
    if (!photo) return null;

    // If photo is an object with url
    if (typeof photo === 'object') {
      if (photo.url && typeof photo.url === 'string') return photo.url;
      if (photo.path && typeof photo.path === 'string') {
        // try to construct a public URL using likely bucket names
        const path = photo.path;
        const buckets = ['project-photos', 'photos', 'public'];
        for (const bucket of buckets) {
          try {
            const { data } = supabase.storage.from(bucket).getPublicUrl(path);
            if (data && data.publicUrl) {
              return data.publicUrl;
            }
          } catch {
            // ignore and try next bucket
          }
        }
        return null;
      }
    }

    // If it's a string
    if (typeof photo === 'string') {
      const str = photo.trim();

      // Already a usable URL or data URI
      if (str.startsWith('http://') || str.startsWith('https://') || str.startsWith('data:')) {
        return str;
      }

      // Might be a JSON string (["...","..."]) -> attempt parse
      if ((str.startsWith('[') || str.startsWith('{')) && (str.includes('http') || str.includes('/'))) {
        try {
          const parsed = JSON.parse(str);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // resolve first entry recursively
            return await resolvePhotoUrl(parsed[0]);
          }
          if (typeof parsed === 'string') return await resolvePhotoUrl(parsed);
        } catch {
          // continue to treat as plain path
        }
      }

      // Looks like a storage path (no http) — try likely buckets
      const buckets = ['project-photos', 'photos', 'public'];
      for (const bucket of buckets) {
        try {
          const { data } = supabase.storage.from(bucket).getPublicUrl(str);
          if (data && data.publicUrl) {
            return data.publicUrl;
          }
        } catch {
          // continue
        }
      }

      // Not resolved
      return null;
    }

    return null;
  };

  // Normalize project details including stages/photos/scope
  const normalizeProject = async (raw: any) => {
    const normalized: any = { ...raw };

    // Stages
    if (typeof raw.stages === 'string') {
      try {
        normalized.stages = JSON.parse(raw.stages);
      } catch {
        normalized.stages = raw.stages ? [raw.stages] : [];
      }
    } else {
      normalized.stages = raw.stages || [];
    }

    // Photos - attempt to get usable URIs
    let rawPhotos: any[] = [];
    if (!raw.photos) {
      rawPhotos = [];
    } else if (typeof raw.photos === 'string') {
      try {
        const p = JSON.parse(raw.photos);
        rawPhotos = Array.isArray(p) ? p : [p];
      } catch {
        rawPhotos = [raw.photos];
      }
    } else if (Array.isArray(raw.photos)) {
      rawPhotos = raw.photos;
    } else {
      rawPhotos = [raw.photos];
    }

    const resolvedPhotosPromises = rawPhotos.map((p) => resolvePhotoUrl(p));
    const resolved = await Promise.all(resolvedPhotosPromises);
    normalized.photos = resolved.map((r) => r || PLACEHOLDER_IMAGE);

    // scope
    if (typeof raw.scope === 'string') {
      try {
        normalized.scope = JSON.parse(raw.scope);
      } catch {
        normalized.scope = raw.scope ? [raw.scope] : [];
      }
    } else {
      normalized.scope = raw.scope || [];
    }

    return normalized;
  };

  const loadProject = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single();

      if (error) {
        console.warn('Failed to load project', error);
        setProject(null);
        setStages([]);
        setPhotos([]);
      } else if (data) {
        const normalized = await normalizeProject(data);
        setProject(normalized);
        setStages(normalized.stages || []);
        setPhotos(normalized.photos || []);
      }
    } catch (err) {
      console.warn('loadProject error', err);
      setProject(null);
      setStages([]);
      setPhotos([]);
    } finally {
      setLoading(false);
    }
  };

  const calculateProgress = (stagesList: any[]) => {
    if (stagesList.length === 0) return 0;
    const completedCount = stagesList.filter(s => s.completed).length;
    return Math.round((completedCount / stagesList.length) * 100);
  };

  const calculateStatus = (stagesList: any[]) => {
    if (stagesList.length === 0) return 'In Progress';
    const allCompleted = stagesList.every(s => s.completed);
    return allCompleted ? 'Completed' : 'In Progress';
  };

  const handleSave = async () => {
    setSaving(true);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const progress = calculateProgress(stages);
    const status = calculateStatus(stages);

    const { error } = await supabase
      .from('projects')
      .update({
        progress,
        status,
        stages,
        photos,
      })
      .eq('id', projectId);

    if (error) {
      Alert.alert('Error', 'Failed to save changes');
    } else {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Success', 'Project updated successfully!');
      // reload normalized project (manager-side changes will be reflected)
      loadProject();
    }
    setSaving(false);
  };

  const toggleStage = (index: number) => {
    const newStages = [...stages];
    newStages[index].completed = !newStages[index].completed;
    if (newStages[index].completed) {
      newStages[index].completedDate = new Date().toISOString();
    } else {
      newStages[index].completedDate = null;
    }
    setStages(newStages);
  };

  // Present choice to take photo or pick from library,
  // request appropriate permissions, then add the returned URI to photos.
  const pickImage = async () => {
    Alert.alert('Add Photo', 'Choose a photo source', [
      {
        text: 'Take Photo',
        onPress: async () => {
          try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
              Alert.alert('Permission needed', 'Please allow access to your camera');
              return;
            }

            const result = await ImagePicker.launchCameraAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              allowsEditing: true,
              aspect: [4, 3],
              quality: 0.8,
            });

            if (!result.canceled && result.assets && result.assets[0] && result.assets[0].uri) {
              const newPhotos = [...photos, result.assets[0].uri];
              setPhotos(newPhotos);
            }
          } catch (err) {
            console.warn('Camera error', err);
            Alert.alert('Error', 'Could not open camera');
          }
        },
      },
      {
        text: 'Choose from Library',
        onPress: async () => {
          try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
              Alert.alert('Permission needed', 'Please allow access to your photos');
              return;
            }

            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              allowsEditing: true,
              aspect: [4, 3],
              quality: 0.8,
            });

            if (!result.canceled && result.assets && result.assets[0] && result.assets[0].uri) {
              const newPhotos = [...photos, result.assets[0].uri];
              setPhotos(newPhotos);
            }
          } catch (err) {
            console.warn('Library error', err);
            Alert.alert('Error', 'Could not open photo library');
          }
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  // Pick image(s) to attach to the update (manager-side). Adds local URIs to `updateSelectedUris`.
  const pickImageForUpdate = async () => {
    try {
      Alert.alert('Add Photo', 'Choose a photo source', [
        {
          text: 'Take Photo',
          onPress: async () => {
            try {
              const { status } = await ImagePicker.requestCameraPermissionsAsync();
              if (status !== 'granted') {
                Alert.alert('Permission needed', 'Please allow access to your camera');
                return;
              }

              const result = await ImagePicker.launchCameraAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                allowsEditing: true,
                aspect: [4, 3],
                quality: 0.8,
              });

              const uri = (result as any).assets?.[0]?.uri ?? (result as any).uri;
              if (uri) setUpdateSelectedUris((prev) => [...prev, uri]);
            } catch (err) {
              console.warn('Camera pick for update error', err);
              Alert.alert('Error', 'Could not take photo');
            }
          },
        },
        {
          text: 'Choose from Library',
          onPress: async () => {
            try {
              const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
              if (status !== 'granted') {
                Alert.alert('Permission needed', 'Please allow access to your photos');
                return;
              }

              const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                allowsMultipleSelection: false,
                quality: 0.8,
              });

              const uri = (result as any).assets?.[0]?.uri ?? (result as any).uri;
              if (uri) setUpdateSelectedUris((prev) => [...prev, uri]);
            } catch (err) {
              console.warn('Library pick for update error', err);
              Alert.alert('Error', 'Could not pick image');
            }
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } catch (err) {
      console.warn('pickImageForUpdate error', err);
      Alert.alert('Image Pick Error', 'Failed to pick image for update');
    }
  };

  const removeUpdateSelectedUri = (index: number) => {
    setUpdateSelectedUris((prev) => prev.filter((_, i) => i !== index));
  };

  const deletePhoto = (index: number) => {
    Alert.alert(
      'Delete Photo',
      'Are you sure you want to delete this photo?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const newPhotos = photos.filter((_, i) => i !== index);
            setPhotos(newPhotos);
          },
        },
      ]
    );
  };

  const postUpdate = async () => {
    if (!updateTitle.trim() || !updateDescription.trim()) {
      Alert.alert('Missing Info', 'Please enter title and description');
      return;
    }
    setSaving(true);
    setUpdateUploading(true);

    const bucket = 'project-photos';

    // Ensure the project folder exists by uploading a tiny placeholder file.
    // This helps in environments where the first object write may fail due to missing path restrictions.
    const ensureFolder = async () => {
      try {
        const keepName = `${projectId}/.keep`;
        const tiny = new Uint8Array([0]); // 1-byte placeholder
        try {
          const { data: keepData, error: keepErr } = await supabase.storage.from(bucket).upload(keepName, tiny, { upsert: true, contentType: 'application/octet-stream' });
          if (keepErr) {
            console.warn('[postUpdate] ensureFolder upload returned error', keepErr);
          } else {
            console.log('[postUpdate] ensureFolder created', keepData);
          }
        } catch (e) {
          console.warn('[postUpdate] ensureFolder upload threw', e);
        }
      } catch (err) {
        console.warn('[postUpdate] ensureFolder failed', err);
      }
    };

    // Best-effort ensure folder exists before uploading images
    await ensureFolder();
    const uploadedUrls: string[] = [];

    const getMimeType = (e: string) => {
      const ex = e.toLowerCase();
      if (ex === 'jpg' || ex === 'jpeg') return 'image/jpeg';
      if (ex === 'png') return 'image/png';
      if (ex === 'webp') return 'image/webp';
      if (ex === 'heic' || ex === 'heif') return 'image/heic';
      return 'application/octet-stream';
    };

    try {
      for (let localUri of updateSelectedUris) {
        try {
          let ext = localUri.split('.').pop()?.split('?')[0] || 'jpg';

          // If image is HEIC/HEIF, convert to JPEG first to avoid runtime/blob issues on some devices
          if (ext.toLowerCase() === 'heic' || ext.toLowerCase() === 'heif') {
            try {
              console.log('[postUpdate] converting HEIC to JPEG via ImageManipulator');
              const converted = await ImageManipulator.manipulateAsync(localUri, [], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });
              if (converted && converted.uri) {
                console.log('[postUpdate] conversion succeeded, new uri:', converted.uri);
                // use converted uri and set extension to jpg
                // eslint-disable-next-line no-param-reassign
                localUri = converted.uri as string;
                ext = 'jpg';
              }
            } catch (convErr) {
              console.warn('[postUpdate] HEIC->JPEG conversion failed', convErr);
            }
          }

          const filename = `${projectId}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;
          const contentType = getMimeType(ext);

          console.log('[postUpdate] uploading image', { localUri, filename, contentType });

          const resp = await fetch(localUri);
          console.log('[postUpdate] fetch response ok?', resp?.ok);
          if (!resp.ok) {
            console.warn('[postUpdate] Failed to fetch local image', localUri, resp.status);
            continue;
          }

          // Use arrayBuffer -> Uint8Array upload path (more reliable across RN runtimes)
          let uploadSucceeded = false;
          try {
            const buffer = await resp.arrayBuffer();
            const uint8 = new Uint8Array(buffer);
            // Try upload normally (without upsert). If that fails due to missing folder/object restrictions,
            // retry with upsert=true to ensure the object is created.
            let uploadData: any = null;
            let uploadError: any = null;
            try {
              const attempt = await supabase.storage.from(bucket).upload(filename, uint8, { cacheControl: '3600', upsert: false, contentType });
              uploadData = attempt.data;
              uploadError = attempt.error;
              console.log('[postUpdate] upload attempt (upsert:false) result', { uploadData, uploadError });
            } catch (err) {
              console.warn('[postUpdate] upload threw on attempt 1', err);
            }

            if (uploadError) {
              // Retry with upsert=true — this will create/overwrite the object and the folder path if needed.
              try {
                const retry = await supabase.storage.from(bucket).upload(filename, uint8, { cacheControl: '3600', upsert: true, contentType });
                uploadData = retry.data;
                uploadError = retry.error;
                console.log('[postUpdate] upload retry (upsert:true) result', { uploadData, uploadError });
              } catch (err) {
                console.warn('[postUpdate] upload threw on retry (upsert:true)', err);
              }
            }

            if (uploadError) {
              console.warn('[postUpdate] Upload error after retries', uploadError);
              uploadSucceeded = false;
            } else {
              uploadSucceeded = true;
            }
          } catch (clientErr) {
            console.warn('[postUpdate] upload path failed', clientErr);
            uploadSucceeded = false;
          }

          // If upload succeeded, derive a public URL and verify it's reachable before adding to payload
          if (uploadSucceeded) {
            try {
              const { data: publicData } = supabase.storage.from(bucket).getPublicUrl(filename);
              const candidate = publicData?.publicUrl ?? filename;

              // Try a quick fetch to ensure the object is accessible (guard against dangling path)
              try {
                const head = await fetch(candidate, { method: 'GET' });
                if (head.ok) {
                  if (!uploadedUrls.includes(candidate)) uploadedUrls.push(candidate);
                } else {
                  console.warn('[postUpdate] public URL returned non-OK', head.status, candidate);
                }
              } catch (headErr) {
                console.warn('[postUpdate] fetch of public URL failed', headErr);
                // still add the path (best-effort)
                if (!uploadedUrls.includes(candidate)) uploadedUrls.push(candidate);
              }
            } catch (e) {
              console.warn('[postUpdate] getPublicUrl after upload failed', e);
              if (!uploadedUrls.includes(filename)) uploadedUrls.push(filename);
            }
          } else {
            console.warn('[postUpdate] upload did not succeed for', filename);
          }
        } catch (e) {
          console.warn('upload individual image failed', e);
        }
      }

      const payload: any = {
        project_id: projectId,
        title: updateTitle,
        description: updateDescription,
        author: 'Manager',
        date: new Date().toISOString(),
        // Send as array when possible so Postgres text[] columns receive a proper array literal
        photos: uploadedUrls.length > 0 ? uploadedUrls : null,
      };

      console.log('[postUpdate] payload about to insert:', payload);

      const { data: insertData, error } = await supabase.from('project_updates').insert(payload).select();
      if (error) {
        console.error('Failed to insert project_update', error);
        Alert.alert('Error', 'Failed to post update');
      } else {
        console.log('[postUpdate] inserted project_update row:', insertData?.[0] ?? insertData);
        // Append uploaded photos to the project's photos field so homeowners can see them
        try {
            if (uploadedUrls.length > 0) {
            const { data: currentProject, error: fetchErr } = await supabase
              .from('projects')
              .select('photos')
              .eq('id', projectId)
              .single();

            let existingPhotos: string[] = [];
            if (!fetchErr && currentProject) {
              const raw = currentProject.photos;
              if (Array.isArray(raw)) {
                existingPhotos = raw;
              } else if (typeof raw === 'string') {
                try {
                  const parsed = JSON.parse(raw);
                  existingPhotos = Array.isArray(parsed) ? parsed : [parsed];
                } catch {
                  existingPhotos = raw ? [raw] : [];
                }
              }
            }

            const newPhotos = [...existingPhotos, ...uploadedUrls];
            // Store as JSON string to be safe for text columns; UI normalizes either format.
            const { error: updateErr } = await supabase
              .from('projects')
              .update({ photos: newPhotos })
              .eq('id', projectId);

            if (updateErr) {
              console.warn('Failed to append photos to project.photos', updateErr);
            }
          }
        } catch (e) {
          console.warn('Error appending photos to project', e);
        }

        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Success', 'Update posted successfully!');
        setShowUpdateModal(false);
        setUpdateTitle('');
        setUpdateDescription('');
        setUpdateSelectedUris([]);
        // reload project updates and photos
        loadProject();
        // debug: fetch latest project_updates row to confirm saved shape
        try {
          const { data: latest, error: latestErr } = await supabase
            .from('project_updates')
            .select('*')
            .eq('project_id', projectId)
            .order('created_at', { ascending: false })
            .limit(1);
          if (!latestErr) console.log('[postUpdate] latest project_update from DB:', latest?.[0]);
        } catch (dbgErr) {
          console.warn('[postUpdate] debug fetch failed', dbgErr);
        }
      }
    } catch (err) {
      console.error('postUpdate error', err);
      Alert.alert('Error', 'Failed to post update');
    } finally {
      setSaving(false);
      setUpdateUploading(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#96D7FE" />
          <Text style={styles.loadingText}>Loading project...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const currentProgress = calculateProgress(stages);
  const currentStatus = calculateStatus(stages);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton} hitSlop={hit}>
          <IconNoPointer>
            <ArrowLeft size={24} color="#96D7FE" strokeWidth={2.5} />
          </IconNoPointer>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Project</Text>
        <TouchableOpacity
          onPress={handleSave}
          style={styles.saveButton}
          disabled={saving}
          hitSlop={hit}
        >
          {saving ? (
            <ActivityIndicator color="#000" size="small" />
          ) : (
            <IconNoPointer>
              <Save size={24} color="#000" strokeWidth={2.5} />
            </IconNoPointer>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scrollView}>
        {/* Project Info */}
        <LinearGradient
          colors={['#1a1a1a', '#0a0a0a']}
          style={styles.section}
        >
          <Text style={styles.projectName}>{project?.homeowner_name}</Text>
          <Text style={styles.projectAddress}>{project?.address}</Text>
          <Text style={styles.projectType}>{project?.project_type}</Text>
        </LinearGradient>

        {/* Progress - Auto Calculated */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Progress (Auto-calculated)</Text>
          <LinearGradient
            colors={['#1a1a1a', '#0a0a0a']}
            style={styles.card}
          >
            <View style={styles.progressDisplay}>
              <Text style={styles.progressPercentLarge}>{currentProgress}%</Text>
              <Text style={styles.progressSubtext}>
                {stages.filter(s => s.completed).length} of {stages.length} stages completed
              </Text>
            </View>
            <View style={styles.progressBarContainer}>
              <View
                style={[styles.progressBar, { width: `${currentProgress}%` }]}
              />
            </View>
          </LinearGradient>
        </View>

        {/* Status - Auto Calculated */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Status (Auto-calculated)</Text>
          <LinearGradient
            colors={['#1a1a1a', '#0a0a0a']}
            style={styles.card}
          >
            <View style={styles.statusDisplay}>
              <View
                style={[
                  styles.statusBadgeLarge,
                  { backgroundColor: currentStatus === 'Completed' ? '#4ade80' : '#96D7FE' },
                ]}
              >
                <Text style={styles.statusTextLarge}>{currentStatus}</Text>
              </View>
              <Text style={styles.statusSubtext}>
                {currentStatus === 'Completed'
                  ? '🎉 All stages completed!'
                  : `${stages.length - stages.filter(s => s.completed).length} stages remaining`}
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* Stages */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Project Stages (Tap to Toggle)</Text>
          {stages.map((stage, index) => (
            <TouchableOpacity
              key={stage.id || index}
              style={[
                styles.stageCard,
                stage.completed && styles.stageCardCompleted,
              ]}
              onPress={() => toggleStage(index)}
              hitSlop={hit}
            >
              <View style={styles.stageContent}>
                {stage.completed ? (
                  <IconNoPointer>
                    <CheckCircle2 size={28} color="#4ade80" strokeWidth={2.5} />
                  </IconNoPointer>
                ) : (
                  <IconNoPointer>
                    <Circle size={28} color="#666" strokeWidth={2.5} />
                  </IconNoPointer>
                )}
                <View style={styles.stageTextContainer}>
                  <Text
                    style={[
                      styles.stageName,
                      stage.completed && styles.stageNameCompleted,
                    ]}
                  >
                    {stage.name}
                  </Text>
                  {stage.completed && stage.completedDate && (
                    <Text style={styles.stageDate}>
                      Completed: {new Date(stage.completedDate).toLocaleDateString()}
                    </Text>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Photos: moved to 'Post Update' modal. Project-level photos grid removed from this screen. */}

        {/* Post Update */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.postUpdateButton}
            onPress={() => setShowUpdateModal(true)}
            hitSlop={hit}
          >
            <IconNoPointer>
              <Megaphone size={20} color="#96D7FE" strokeWidth={2.5} />
            </IconNoPointer>
            <Text style={styles.postUpdateButtonText}>Post Update</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Post Update Modal */}
      <Modal
        visible={showUpdateModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => { Keyboard.dismiss(); setShowUpdateModal(false); }}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ width: '100%' }}>
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Post Project Update</Text>

                <TextInput
                  style={styles.modalInput}
                  placeholder="Update Title"
                  placeholderTextColor="#666"
                  value={updateTitle}
                  onChangeText={setUpdateTitle}
                />

                <TextInput
                  style={[styles.modalInput, styles.modalTextArea]}
                  placeholder="Update Description"
                  placeholderTextColor="#666"
                  value={updateDescription}
                  onChangeText={setUpdateDescription}
                  multiline
                  numberOfLines={4}
                />

                {/* Image picker for update */}
                <View style={{ marginTop: 12, marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <Text style={{ color: '#96D7FE', fontWeight: '600' }}>Photos</Text>
                    <TouchableOpacity onPress={pickImageForUpdate} style={{ padding: 8 }} hitSlop={hit}>
                      <IconNoPointer>
                        <Camera size={18} color="#96D7FE" strokeWidth={2} />
                      </IconNoPointer>
                    </TouchableOpacity>
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {updateSelectedUris.map((uri, i) => (
                      <View key={i} style={{ marginRight: 8, position: 'relative' }}>
                        <Image source={{ uri }} style={{ width: 120, height: 90, borderRadius: 8 }} />
                        <TouchableOpacity onPress={() => removeUpdateSelectedUri(i)} style={{ position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(0,0,0,0.6)', width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' }} hitSlop={hit}>
                          <IconNoPointer>
                            <Trash2 size={14} color="#fff" strokeWidth={2} />
                          </IconNoPointer>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                </View>

                <View style={styles.modalButtons}>
                  <TouchableOpacity
                    style={styles.modalCancelButton}
                    onPress={() => { Keyboard.dismiss(); setShowUpdateModal(false); }}
                    hitSlop={hit}
                  >
                    <Text style={styles.modalCancelButtonText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.modalPostButton}
                    onPress={() => { Keyboard.dismiss(); postUpdate(); }}
                    disabled={saving}
                    hitSlop={hit}
                  >
                    {saving ? (
                      <ActivityIndicator color="#000" size="small" />
                    ) : (
                      <Text style={styles.modalPostButtonText}>Post Update</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#96D7FE',
    marginTop: 16,
    fontSize: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1a1a1a',
    borderWidth: 1,
    borderColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  saveButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#96D7FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  section: {
    padding: 20,
    paddingTop: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  projectName: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  projectAddress: {
    color: '#666',
    fontSize: 16,
    marginBottom: 4,
  },
  projectType: {
    color: '#96D7FE',
    fontSize: 14,
  },
  card: {
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
  },
  progressDisplay: {
    alignItems: 'center',
    marginBottom: 16,
  },
  progressPercentLarge: {
    color: '#96D7FE',
    fontSize: 48,
    fontWeight: 'bold',
  },
  progressSubtext: {
    color: '#666',
    fontSize: 14,
    marginTop: 4,
  },
  progressBarContainer: {
    height: 12,
    backgroundColor: '#1a1a1a',
    borderRadius: 6,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#96D7FE',
    borderRadius: 6,
  },
  statusDisplay: {
    alignItems: 'center',
  },
  statusBadgeLarge: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 16,
    marginBottom: 8,
  },
  statusTextLarge: {
    color: '#000',
    fontSize: 20,
    fontWeight: 'bold',
  },
  statusSubtext: {
    color: '#666',
    fontSize: 14,
  },
  stageCard: {
    backgroundColor: '#1a1a1a',
    borderWidth: 2,
    borderColor: '#333',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  stageCardCompleted: {
    backgroundColor: '#0a2f1a',
    borderColor: '#4ade80',
  },
  stageContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stageTextContainer: {
    flex: 1,
  },
  stageName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  stageNameCompleted: {
    color: '#4ade80',
  },
  stageDate: {
    color: '#666',
    fontSize: 12,
    marginTop: 4,
  },
  addPhotoButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#96D7FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  photoContainer: {
    position: 'relative',
    width: '31%',
    aspectRatio: 1,
  },
  photo: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
  },
  deletePhotoButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  postUpdateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(150, 215, 254, 0.1)',
    borderWidth: 2,
    borderColor: '#96D7FE',
    borderRadius: 12,
    padding: 16,
  },
  postUpdateButtonText: {
    color: '#96D7FE',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    borderWidth: 1,
    borderColor: '#333',
  },
  modalTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  modalInput: {
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 12,
    padding: 16,
    color: '#fff',
    fontSize: 16,
    marginBottom: 16,
  },
  modalTextArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelButton: {
    flex: 1,
    backgroundColor: '#333',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  modalCancelButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalPostButton: {
    flex: 1,
    backgroundColor: '#96D7FE',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  modalPostButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
