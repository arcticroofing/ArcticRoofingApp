import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
  StyleSheet as RNStyleSheet,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../services/supabase';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import {
  LayoutDashboard,
  FolderKanban,
  Gift,
  LogOut,
  Plus,
  Camera,
  TrendingUp,
  DollarSign,
  CheckCircle2,
  Clock,
  Phone,
  Mail,
  Trash2,
  Settings,
  ChevronRight,
} from 'lucide-react-native';

// Small wrapper to disable pointer events on icon views so parent touchables receive touches
const IconNoPointer = ({ children }: { children: React.ReactNode }) => (
  <View pointerEvents="none">{children}</View>
);

export const ManagerDashboardScreen = ({ navigation }: any) => {
  const [manager, setManager] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'projects' | 'referrals' | 'settings'>('overview');
  
  // Data states
  const [projects, setProjects] = useState<any[]>([]);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [stats, setStats] = useState({
    totalProjects: 0,
    activeProjects: 0,
    completedProjects: 0,
    totalReferrals: 0,
    pendingReferrals: 0,
    approvedReferrals: 0,
    totalRewards: 0,
  });

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    // Real-time subscriptions
    const projectsChannel = supabase
      .channel('manager-projects')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'projects',
        },
        () => {
          console.log('🔄 Projects updated');
          loadProjects();
        }
      )
      .subscribe();

    const referralsChannel = supabase
      .channel('manager-referrals')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'referrals',
        },
        () => {
          console.log('🔄 Referrals updated');
          loadReferrals();
        }
      )
      .subscribe();

    return () => {
      projectsChannel.unsubscribe();
      referralsChannel.unsubscribe();
    };
  }, []);

  const loadData = async () => {
    try {
      const sessionData = await AsyncStorage.getItem('managerSession');
      if (!sessionData) {
        navigation.replace('ManagerLogin');
        return;
      }

      const managerData = JSON.parse(sessionData);
      setManager(managerData);

      await Promise.all([loadProjects(), loadReferrals()]);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadProjects = async () => {
    try {
      // Load all projects (no manager filtering for now)
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error loading projects:', error);
        return;
      }

      console.log('📊 Projects loaded:', data?.length);
      setProjects(data || []);
      
      const totalProjects = data?.length || 0;
      const activeProjects = data?.filter(p => p.status === 'In Progress').length || 0;
      const completedProjects = data?.filter(p => p.status === 'Completed').length || 0;

      setStats(prev => ({
        ...prev,
        totalProjects,
        activeProjects,
        completedProjects,
      }));
    } catch (error) {
      console.error('Error loading projects:', error);
    }
  };

  const loadReferrals = async () => {
    try {
      // Load all referrals (no manager filtering for now)
      const { data, error } = await supabase
        .from('referrals')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error loading referrals:', error);
        return;
      }

      console.log('📊 Referrals loaded:', data?.length);
      setReferrals(data || []);

      const totalReferrals = data?.length || 0;
      const pendingReferrals = data?.filter(r => r.status === 'pending').length || 0;
      const approvedReferrals = data?.filter(r => r.status === 'approved').length || 0;
      const totalRewards = data?.reduce((sum, r) => sum + (parseFloat(r.reward_amount) || 0), 0) || 0;

      setStats(prev => ({
        ...prev,
        totalReferrals,
        pendingReferrals,
        approvedReferrals,
        totalRewards,
      }));
    } catch (error) {
      console.error('Error loading referrals:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleLogout = async () => {
    await AsyncStorage.removeItem('managerSession');
    navigation.replace('Welcome');
  };

  const updateReferralStatus = async (id: string, newStatus: string, referredName: string) => {
    const updates: any = { status: newStatus };
    
    if (newStatus === 'contacted') {
      updates.contacted_at = new Date().toISOString();
    } else if (newStatus === 'signed') {
      updates.signed_at = new Date().toISOString();
    } else if (newStatus === 'approved') {
      updates.approved_at = new Date().toISOString();
      
      const referrer = referrals.find(r => r.id === id);
      if (referrer) {
        const { count } = await supabase
          .from('referrals')
          .select('*', { count: 'exact', head: true })
          .eq('referrer_id', referrer.referrer_id)
          .eq('status', 'approved');
        
        const approvedCount = (count || 0) + 1;
        const cyclePosition = approvedCount % 5;
        updates.reward_amount = cyclePosition === 0 ? 400 : 200;
      }
    }

    await supabase
      .from('referrals')
      .update(updates)
      .eq('id', id);

    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Success', `${referredName} marked as ${newStatus}`);
    loadReferrals();
  };

  const deleteReferral = async (id: string, referredName: string) => {
    Alert.alert(
      'Delete Referral',
      `Are you sure you want to delete the referral for ${referredName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await supabase.from('referrals').delete().eq('id', id);
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            loadReferrals();
          },
        },
      ]
    );
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'In Progress':
        return '#96D7FE';
      case 'Completed':
        return '#4ade80';
      case 'On Hold':
        return '#fbbf24';
      default:
        return '#6b7280';
    }
  };

  // Upload a photo to Supabase Storage and create a project_update row that stores the storage path
  // Usage: pass a local file URI (expo-image-picker or file picker) and the project id
  const uploadPhotoAndCreateUpdate = async (projectId: string, localUri: string) => {
    try {
      if (!projectId || !localUri) throw new Error('Missing projectId or file URI');

      const bucket = 'project-photos';
      const ext = localUri.split('.').pop()?.split('?')[0] || 'jpg';
      const filename = `${projectId}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;

      // infer a content type from extension
      const getMimeType = (e: string) => {
        const ex = e.toLowerCase();
        if (ex === 'jpg' || ex === 'jpeg') return 'image/jpeg';
        if (ex === 'png') return 'image/png';
        if (ex === 'webp') return 'image/webp';
        if (ex === 'heic' || ex === 'heif') return 'image/heic';
        return 'application/octet-stream';
      };

      const contentType = getMimeType(ext);

      // fetch local file and convert to a Blob that has a proper contentType
      const resp = await fetch(localUri);
      if (!resp.ok) throw new Error(`Failed to fetch local file: ${resp.status}`);

      // Some RN runtimes return a Blob without a type set; ensure it is set.
      let blob: any = await resp.blob();
      if (!blob || !blob.type) {
        const buffer = await resp.arrayBuffer();
        blob = new Blob([buffer], { type: contentType });
      }

      console.log('[upload] uploading to supabase:', { bucket, filename, contentType, localUri });

      // upload to storage; include contentType option where supported
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(filename, blob, { cacheControl: '3600', upsert: false, contentType });

      if (uploadError) {
        console.error('[upload] Storage upload error', uploadError);
        throw uploadError;
      }

      console.log('[upload] storage upload succeeded', uploadData);

      // Try to get a public URL (for public buckets). If not available, request a signed URL as a fallback.
      let publicUrl: string | null = null;
      try {
        const { data: urlData, error: urlErr } = supabase.storage.from(bucket).getPublicUrl(filename);
        if (urlErr) console.warn('[upload] getPublicUrl returned error', urlErr);
        publicUrl = urlData?.publicUrl ?? urlData?.publicURL ?? urlData?.url ?? null;
      } catch (e) {
        console.warn('[upload] getPublicUrl failed', e);
      }

      if (!publicUrl) {
        try {
          const signedTTL = 60 * 60; // 1 hour
          const { data: signedData, error: signedErr } = await supabase.storage.from(bucket).createSignedUrl(filename, signedTTL);
          if (signedErr) console.warn('[upload] createSignedUrl error', signedErr);
          publicUrl = signedData?.signedUrl ?? null;
        } catch (e) {
          console.warn('[upload] createSignedUrl failed', e);
        }
      }

      console.log('[upload] publicUrl resolved', publicUrl);

      // Verify that the resolved public/signed URL is reachable from the device.
      if (publicUrl) {
        try {
          console.log('[upload] verifying publicUrl via fetch', publicUrl);
          const checkResp = await fetch(publicUrl, { method: 'GET' });
          console.log('[upload] publicUrl fetch status', checkResp.status, checkResp.ok);
          try {
            const ct = checkResp.headers.get('content-type');
            const cl = checkResp.headers.get('content-length');
            console.log('[upload] publicUrl headers', { 'content-type': ct, 'content-length': cl });
          } catch (hErr) {
            console.warn('[upload] unable to read response headers', hErr);
          }
          if (!checkResp.ok) {
            console.warn('[upload] publicUrl returned non-OK status', checkResp.status);
            // Optionally, fall back to signed URL attempt already done above
          }
        } catch (fetchErr) {
          console.warn('[upload] failed to fetch publicUrl', fetchErr);
        }
      } else {
        console.warn('[upload] no publicUrl available to verify');
      }

      // insert a project_updates row referencing the storage path (store storage key in `photos`).
      const payload: any = {
        project_id: projectId,
        title: 'Photo uploaded',
        description: 'Manager added a photo',
        author: manager?.name || 'Manager',
        date: new Date().toISOString(),
        photos: [filename],
      };

      // Do not assume the DB has a `meta_photos_public` column — insert only the payload fields supported by your schema.
      const { data: insertData, error: insertError } = await supabase.from('project_updates').insert(payload).select();
      if (insertError) {
        console.error('[upload] Insert project_update error', insertError);
        throw insertError;
      }


      console.log('[upload] project_update inserted', insertData?.[0]?.id ?? insertData);

      // If the `photos` column was not saved by the insert (some DB schemas or triggers may clear it),
      // attempt an explicit update to ensure the storage key is present on the record.
      try {
        const inserted = insertData?.[0];
        if (inserted && inserted.id) {
          const storedPhotos = inserted.photos;
          console.log('[upload] inserted.photos value', storedPhotos);
          if (!storedPhotos || !Array.isArray(storedPhotos) || storedPhotos.length === 0 || !storedPhotos.includes(filename)) {
            console.log('[upload] photos field empty or missing; attempting explicit update', { id: inserted.id, filename });
            const { data: updData, error: updErr } = await supabase
              .from('project_updates')
              .update({ photos: [filename] })
              .eq('id', inserted.id)
              .select();
            if (updErr) {
              console.warn('[upload] failed to update photos on project_update', updErr);
            } else {
              console.log('[upload] successfully updated photos on project_update', updData?.[0]?.photos ?? updData);
            }
          }

          // Try to set a photos_public column if it exists (do not fail if it doesn't).
          if (publicUrl) {
            try {
              const { data: pubData, error: pubErr } = await supabase
                .from('project_updates')
                .update({ photos_public: [publicUrl] })
                .eq('id', inserted.id)
                .select();
              if (pubErr) {
                console.warn('[upload] photos_public update error (column may not exist)', pubErr);
              } else {
                console.log('[upload] photos_public set', pubData?.[0]?.photos_public ?? pubData);
              }
            } catch (e) {
              console.warn('[upload] photos_public update threw', e);
            }
          }
        }
      } catch (e) {
        console.warn('[upload] error while verifying/inserting photos into project_update', e);
      }

      Alert.alert('Uploaded', 'Photo uploaded and attached to project updates.');

      // refresh lists to reflect new photo/update
      await loadProjects();
      await loadReferrals();
    } catch (err: any) {
      console.error('[uploadPhotoAndCreateUpdate] error', err);
      Alert.alert('Upload Error', err?.message || 'Failed to upload photo');
    }
  };

  // Pick an image from the device and upload it using uploadPhotoAndCreateUpdate
  const pickAndUploadPhoto = async (projectId: string) => {
    try {
      const { granted } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!granted) {
        Alert.alert('Permission required', 'Please allow photo library access to upload photos.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
      });

      // Support both old and new API shapes
      const localUri = (result as any).assets?.[0]?.uri ?? (result as any).uri;
      if (!localUri) return;

      await uploadPhotoAndCreateUpdate(projectId, localUri);
    } catch (err: any) {
      console.error('pickAndUploadPhoto error', err);
      Alert.alert('Upload failed', err?.message || 'Failed to pick or upload photo');
    }
  };

  const getReferralStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return '#fbbf24';
      case 'contacted':
        return '#60a5fa';
      case 'signed':
        return '#a78bfa';
      case 'approved':
        return '#4ade80';
      case 'rejected':
        return '#ef4444';
      default:
        return '#6b7280';
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#96D7FE" />
          <Text style={styles.loadingText}>Loading dashboard...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Manager Portal</Text>
          <Text style={styles.name}>{manager?.name}</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutIcon} hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }}>
          <IconNoPointer>
            <LogOut size={20} color="#96D7FE" strokeWidth={2.5} />
          </IconNoPointer>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#96D7FE"
          />
        }
      >
        {activeTab === 'overview' && (
          <>
            {/* Stats Cards */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Dashboard Overview</Text>
              <View style={styles.statsGrid}>
                <LinearGradient
                  colors={['#1a1a1a', '#0a0a0a']}
                  style={styles.statCard}
                >
                  <IconNoPointer>
                    <FolderKanban size={32} color="#96D7FE" strokeWidth={2.5} />
                  </IconNoPointer>
                  <Text style={styles.statNumber}>{stats.totalProjects}</Text>
                  <Text style={styles.statLabel}>Total Projects</Text>
                </LinearGradient>

                <LinearGradient
                  colors={['#1a1a1a', '#0a0a0a']}
                  style={styles.statCard}
                >
                  <IconNoPointer>
                    <TrendingUp size={32} color="#96D7FE" strokeWidth={2.5} />
                  </IconNoPointer>
                  <Text style={styles.statNumber}>{stats.activeProjects}</Text>
                  <Text style={styles.statLabel}>Active</Text>
                </LinearGradient>

                <LinearGradient
                  colors={['#1a1a1a', '#0a0a0a']}
                  style={styles.statCard}
                >
                  <IconNoPointer>
                    <CheckCircle2 size={32} color="#4ade80" strokeWidth={2.5} />
                  </IconNoPointer>
                  <Text style={styles.statNumber}>{stats.completedProjects}</Text>
                  <Text style={styles.statLabel}>Completed</Text>
                </LinearGradient>

                <LinearGradient
                  colors={['#1a1a1a', '#0a0a0a']}
                  style={styles.statCard}
                >
                  <IconNoPointer>
                    <Gift size={32} color="#96D7FE" strokeWidth={2.5} />
                  </IconNoPointer>
                  <Text style={styles.statNumber}>{stats.totalReferrals}</Text>
                  <Text style={styles.statLabel}>Referrals</Text>
                </LinearGradient>

                <LinearGradient
                  colors={['#1a1a1a', '#0a0a0a']}
                  style={styles.statCard}
                >
                  <IconNoPointer>
                    <Clock size={32} color="#fbbf24" strokeWidth={2.5} />
                  </IconNoPointer>
                  <Text style={styles.statNumber}>{stats.pendingReferrals}</Text>
                  <Text style={styles.statLabel}>Pending</Text>
                </LinearGradient>

                <LinearGradient
                  colors={['#1a1a1a', '#0a0a0a']}
                  style={styles.statCard}
                >
                  <IconNoPointer>
                    <DollarSign size={32} color="#4ade80" strokeWidth={2.5} />
                  </IconNoPointer>
                  <Text style={styles.statNumber}>${stats.totalRewards}</Text>
                  <Text style={styles.statLabel}>Rewards</Text>
                </LinearGradient>
              </View>
            </View>

            {/* Recent Projects */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Recent Projects</Text>
                <TouchableOpacity onPress={() => setActiveTab('projects')}>
                  <Text style={styles.seeAllText}>See All →</Text>
                </TouchableOpacity>
              </View>
              {projects.slice(0, 3).map((project) => (
                <TouchableOpacity
                  key={project.id}
                  onPress={() => navigation.navigate('ProjectDetail', { projectId: project.id })}
                  activeOpacity={0.8}
                >
                  <LinearGradient
                    colors={['#1a1a1a', '#0a0a0a']}
                    style={styles.projectCard}
                  >
                    <View style={styles.projectHeader}>
                      <View style={styles.projectInfo}>
                        <Text style={styles.projectName}>{project.homeowner_name}</Text>
                        <Text style={styles.projectAddress}>{project.address}</Text>
                      </View>
                      <View style={styles.projectHeaderRight}>
                        <View
                          style={[
                            styles.statusBadge,
                            { backgroundColor: getStatusColor(project.status) },
                          ]}
                        >
                          <Text style={styles.statusText}>{project.status}</Text>
                        </View>

                        <TouchableOpacity onPress={() => pickAndUploadPhoto(project.id)} hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }} style={{ marginRight: 8 }}>
                          <IconNoPointer>
                            <Camera size={18} color="#96D7FE" strokeWidth={2.2} />
                          </IconNoPointer>
                        </TouchableOpacity>

                        <IconNoPointer>
                          <ChevronRight size={20} color="#666" strokeWidth={2.5} />
                        </IconNoPointer>
                      </View>
                    </View>
                    <View style={styles.progressSection}>
                      <View style={styles.progressHeader}>
                        <Text style={styles.progressLabel}>Progress</Text>
                        <Text style={styles.progressPercent}>{project.progress}%</Text>
                      </View>
                      <View style={styles.progressBarContainer}>
                        <View
                          style={[styles.progressBar, { width: `${project.progress}%` }]}
                        />
                      </View>
                    </View>
                  </LinearGradient>
                </TouchableOpacity>
              ))}
            </View>

            {/* Recent Referrals */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Recent Referrals</Text>
                <TouchableOpacity onPress={() => setActiveTab('referrals')}>
                  <Text style={styles.seeAllText}>See All →</Text>
                </TouchableOpacity>
              </View>
              {referrals.slice(0, 3).map((referral) => (
                <LinearGradient
                  key={referral.id}
                  colors={['#1a1a1a', '#0a0a0a']}
                  style={styles.referralCard}
                >
                  <View style={styles.referralHeader}>
                    <View style={styles.referralInfo}>
                      <Text style={styles.referralName}>{referral.referred_name}</Text>
                      <Text style={styles.referralPhone}>{referral.referred_phone}</Text>
                      <Text style={styles.referralReferrer}>
                        By: {referral.referrer_name}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.referralStatusBadge,
                        { backgroundColor: getReferralStatusColor(referral.status) },
                      ]}
                    >
                      <Text style={styles.statusText}>
                        {referral.status.charAt(0).toUpperCase() + referral.status.slice(1)}
                      </Text>
                    </View>
                  </View>
                </LinearGradient>
              ))}
            </View>
          </>
        )}

        {activeTab === 'projects' && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>All Projects</Text>
              <TouchableOpacity
                style={styles.addButton}
                onPress={() => Alert.alert('Coming Soon', 'Add project feature coming soon!')}
                hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }}
              >
                <IconNoPointer>
                  <Plus size={20} color="#000" strokeWidth={2.5} />
                </IconNoPointer>
              </TouchableOpacity>
            </View>
            {projects.map((project) => (
              <TouchableOpacity
                key={project.id}
                onPress={() => navigation.navigate('ProjectDetail', { projectId: project.id })}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={['#1a1a1a', '#0a0a0a']}
                  style={styles.projectCard}
                >
                  <View style={styles.projectHeader}>
                    <View style={styles.projectInfo}>
                      <Text style={styles.projectName}>{project.homeowner_name}</Text>
                      <Text style={styles.projectAddress}>{project.address}</Text>
                      <Text style={styles.projectType}>{project.project_type}</Text>
                    </View>
                    <View style={styles.projectHeaderRight}>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: getStatusColor(project.status) },
                        ]}
                      >
                        <Text style={styles.statusText}>{project.status}</Text>
                      </View>

                      <TouchableOpacity onPress={() => pickAndUploadPhoto(project.id)} hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }} style={{ marginRight: 8 }}>
                        <IconNoPointer>
                          <Camera size={18} color="#96D7FE" strokeWidth={2.2} />
                        </IconNoPointer>
                      </TouchableOpacity>

                      <IconNoPointer>
                        <ChevronRight size={20} color="#666" strokeWidth={2.5} />
                      </IconNoPointer>
                    </View>
                  </View>
                  <View style={styles.progressSection}>
                    <View style={styles.progressHeader}>
                      <Text style={styles.progressLabel}>Progress</Text>
                      <Text style={styles.progressPercent}>{project.progress}%</Text>
                    </View>
                    <View style={styles.progressBarContainer}>
                      <View
                        style={[styles.progressBar, { width: `${project.progress}%` }]}
                      />
                    </View>
                  </View>
                  <View style={styles.projectDetails}>
                    <Text style={styles.projectDetailText}>
                      Budget: ${project.budget?.toLocaleString()}
                    </Text>
                    <Text style={styles.projectDetailText}>
                      Start: {new Date(project.start_date).toLocaleDateString()}
                    </Text>
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {activeTab === 'referrals' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>All Referrals ({referrals.length})</Text>
            {referrals.length === 0 ? (
              <View style={styles.emptyState}>
                <IconNoPointer>
                  <Gift size={64} color="#666" strokeWidth={2} />
                </IconNoPointer>
                <Text style={styles.emptyStateText}>No referrals yet</Text>
                <Text style={styles.emptyStateSubtext}>
                  Referrals will appear here when homeowners submit them
                </Text>
              </View>
            ) : (
              referrals.map((referral) => (
                <LinearGradient
                  key={referral.id}
                  colors={['#1a1a1a', '#0a0a0a']}
                  style={styles.referralDetailCard}
                >
                  <View style={styles.referralDetailHeader}>
                    <View style={styles.referralDetailInfo}>
                      <Text style={styles.referralDetailName}>{referral.referred_name}</Text>
                      <View style={styles.referralContactInfo}>
                        <View style={styles.contactItem}>
                          <IconNoPointer>
                            <Phone size={14} color="#96D7FE" strokeWidth={2.5} />
                          </IconNoPointer>
                          <Text style={styles.contactText}>{referral.referred_phone}</Text>
                        </View>
                        {referral.referred_email && (
                          <View style={styles.contactItem}>
                            <IconNoPointer>
                              <Mail size={14} color="#96D7FE" strokeWidth={2.5} />
                            </IconNoPointer>
                            <Text style={styles.contactText}>{referral.referred_email}</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.referralReferrer}>
                        Referred by: {referral.referrer_name}
                      </Text>
                      {referral.notes && (
                        <View style={styles.notesContainer}>
                          <Text style={styles.notesLabel}>Notes:</Text>
                          <Text style={styles.referralNotes}>{referral.notes}</Text>
                        </View>
                      )}
                    </View>
                    <View
                      style={[
                        styles.referralStatusBadge,
                        { backgroundColor: getReferralStatusColor(referral.status) },
                      ]}
                    >
                      <Text style={styles.statusText}>
                        {referral.status.charAt(0).toUpperCase() + referral.status.slice(1)}
                      </Text>
                    </View>
                  </View>

                  {/* Reward Display */}
                  {referral.status === 'approved' && referral.reward_amount > 0 && (
                    <View style={styles.rewardBadge}>
                      <Text style={styles.rewardText}>
                        {referral.reward_amount >= 400 ? '🏔️' : '🧊'} ${referral.reward_amount} Reward
                      </Text>
                    </View>
                  )}

                  {/* Status Management Buttons */}
                  <View style={styles.statusManagement}>
                    <Text style={styles.statusManagementTitle}>Update Status:</Text>
                    <View style={styles.statusButtonsGrid}>
                      <TouchableOpacity
                        style={[
                          styles.statusManagementButton,
                          referral.status === 'pending' && styles.statusManagementButtonActive,
                          styles.statusPending,
                        ]}
                        onPress={() => updateReferralStatus(referral.id, 'pending', referral.referred_name)}
                        disabled={referral.status === 'pending'}
                      >
                        <Text style={[
                          styles.statusManagementButtonText,
                          referral.status === 'pending' && styles.statusManagementButtonTextActive,
                        ]}>
                          ⏳ Pending
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.statusManagementButton,
                          referral.status === 'contacted' && styles.statusManagementButtonActive,
                          styles.statusContacted,
                        ]}
                        onPress={() => updateReferralStatus(referral.id, 'contacted', referral.referred_name)}
                        disabled={referral.status === 'contacted'}
                      >
                        <Text style={[
                          styles.statusManagementButtonText,
                          referral.status === 'contacted' && styles.statusManagementButtonTextActive,
                        ]}>
                          📞 Contacted
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.statusManagementButton,
                          referral.status === 'signed' && styles.statusManagementButtonActive,
                          styles.statusSigned,
                        ]}
                        onPress={() => updateReferralStatus(referral.id, 'signed', referral.referred_name)}
                        disabled={referral.status === 'signed'}
                      >
                        <Text style={[
                          styles.statusManagementButtonText,
                          referral.status === 'signed' && styles.statusManagementButtonTextActive,
                        ]}>
                          ✍️ Signed
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.statusManagementButton,
                          referral.status === 'approved' && styles.statusManagementButtonActive,
                          styles.statusApproved,
                        ]}
                        onPress={() => updateReferralStatus(referral.id, 'approved', referral.referred_name)}
                        disabled={referral.status === 'approved'}
                      >
                        <Text style={[
                          styles.statusManagementButtonText,
                          referral.status === 'approved' && styles.statusManagementButtonTextActive,
                        ]}>
                          ✅ Approved
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.statusManagementButton,
                          referral.status === 'rejected' && styles.statusManagementButtonActive,
                          styles.statusRejected,
                        ]}
                        onPress={() => updateReferralStatus(referral.id, 'rejected', referral.referred_name)}
                        disabled={referral.status === 'rejected'}
                      >
                        <Text style={[
                          styles.statusManagementButtonText,
                          referral.status === 'rejected' && styles.statusManagementButtonTextActive,
                        ]}>
                          ❌ Rejected
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.statusManagementButton, styles.deleteButtonFull]}
                        onPress={() => deleteReferral(referral.id, referral.referred_name)}
                      >
                        <IconNoPointer>
                          <Trash2 size={16} color="#ef4444" strokeWidth={2.5} />
                        </IconNoPointer>
                        <Text style={styles.deleteButtonText}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Timeline */}
                  <View style={styles.timelineContainer}>
                    <Text style={styles.timelineTitle}>Timeline:</Text>
                    <View style={styles.timelineItem}>
                      <Text style={styles.timelineLabel}>Submitted:</Text>
                      <Text style={styles.timelineDate}>
                        {new Date(referral.created_at).toLocaleDateString()}
                      </Text>
                    </View>
                    {referral.contacted_at && (
                      <View style={styles.timelineItem}>
                        <Text style={styles.timelineLabel}>Contacted:</Text>
                        <Text style={styles.timelineDate}>
                          {new Date(referral.contacted_at).toLocaleDateString()}
                        </Text>
                      </View>
                    )}
                    {referral.signed_at && (
                      <View style={styles.timelineItem}>
                        <Text style={styles.timelineLabel}>Signed:</Text>
                        <Text style={styles.timelineDate}>
                          {new Date(referral.signed_at).toLocaleDateString()}
                        </Text>
                      </View>
                    )}
                    {referral.approved_at && (
                      <View style={styles.timelineItem}>
                        <Text style={styles.timelineLabel}>Approved:</Text>
                        <Text style={styles.timelineDate}>
                          {new Date(referral.approved_at).toLocaleDateString()}
                        </Text>
                      </View>
                    )}
                  </View>
                </LinearGradient>
              ))
            )}
          </View>
        )}

        {activeTab === 'settings' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Settings</Text>
            <LinearGradient
              colors={['#1a1a1a', '#0a0a0a']}
              style={styles.settingsCard}
            >
              <View style={styles.settingsItem}>
                <Text style={styles.settingsLabel}>Name</Text>
                <Text style={styles.settingsValue}>{manager?.name}</Text>
              </View>
              <View style={styles.settingsItem}>
                <Text style={styles.settingsLabel}>Email</Text>
                <Text style={styles.settingsValue}>{manager?.email}</Text>
              </View>
              <View style={styles.settingsItem}>
                <Text style={styles.settingsLabel}>Phone</Text>
                <Text style={styles.settingsValue}>{manager?.phone}</Text>
              </View>
            </LinearGradient>

            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }}>
              <IconNoPointer>
                <LogOut size={20} color="#ef4444" strokeWidth={2.5} />
              </IconNoPointer>
              <Text style={styles.logoutButtonText}>Logout</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom tabs: BlurView is background (pointerEvents="none"), touchables are in a foreground View */}
      <View style={styles.bottomTabContainer}>
        {/* background blur — does not receive pointer events so it won't block touches */}
        <BlurView
          intensity={80}
          tint="dark"
          style={[RNStyleSheet.absoluteFill, styles.bottomTabBarBackground]}
          pointerEvents="none"
        />

        {/* Foreground bar that contains the interactive buttons */}
        <View style={styles.bottomTabBar}>
          <TouchableOpacity
            style={styles.bottomTab}
            onPress={() => setActiveTab('overview')}
            hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }}
          >
            <View style={[styles.bottomTabIconContainer, activeTab === 'overview' && styles.bottomTabIconActive]}>
              <IconNoPointer>
                <LayoutDashboard
                  size={28}
                  color={activeTab === 'overview' ? '#000' : '#96D7FE'}
                  strokeWidth={2.5}
                />
              </IconNoPointer>
            </View>
            <Text style={[styles.bottomTabLabel, activeTab === 'overview' && styles.bottomTabLabelActive]}>
              Overview
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bottomTab}
            onPress={() => setActiveTab('projects')}
            hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }}
          >
            <View style={[styles.bottomTabIconContainer, activeTab === 'projects' && styles.bottomTabIconActive]}>
              <IconNoPointer>
                <FolderKanban
                  size={28}
                  color={activeTab === 'projects' ? '#000' : '#96D7FE'}
                  strokeWidth={2.5}
                />
              </IconNoPointer>
              {stats.activeProjects > 0 && (
                <View style={styles.bottomTabBadge}>
                  <Text style={styles.bottomTabBadgeText}>{stats.activeProjects}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.bottomTabLabel, activeTab === 'projects' && styles.bottomTabLabelActive]}>
              Projects
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bottomTab}
            onPress={() => setActiveTab('referrals')}
            hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }}
          >
            <View style={[styles.bottomTabIconContainer, activeTab === 'referrals' && styles.bottomTabIconActive]}>
              <IconNoPointer>
                <Gift
                  size={28}
                  color={activeTab === 'referrals' ? '#000' : '#96D7FE'}
                  strokeWidth={2.5}
                />
              </IconNoPointer>
              {stats.pendingReferrals > 0 && (
                <View style={styles.bottomTabBadge}>
                  <Text style={styles.bottomTabBadgeText}>{stats.pendingReferrals}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.bottomTabLabel, activeTab === 'referrals' && styles.bottomTabLabelActive]}>
              Referrals
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bottomTab}
            onPress={() => setActiveTab('settings')}
            hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }}
          >
            <View style={[styles.bottomTabIconContainer, activeTab === 'settings' && styles.bottomTabIconActive]}>
              <IconNoPointer>
                <Settings
                  size={28}
                  color={activeTab === 'settings' ? '#000' : '#96D7FE'}
                  strokeWidth={2.5}
                />
              </IconNoPointer>
            </View>
            <Text style={[styles.bottomTabLabel, activeTab === 'settings' && styles.bottomTabLabelActive]}>
              Settings
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  scrollView: {
    flex: 1,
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
  },
  greeting: {
    color: '#666',
    fontSize: 16,
  },
  name: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
  },
  logoutIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1a1a1a',
    borderWidth: 1,
    borderColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
  },
  section: {
    padding: 20,
    paddingTop: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  seeAllText: {
    color: '#96D7FE',
    fontSize: 14,
  },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#96D7FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    width: '31%',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
    alignItems: 'center',
  },
  statNumber: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 8,
    marginBottom: 4,
  },
  statLabel: {
    color: '#666',
    fontSize: 11,
    textAlign: 'center',
  },
  projectCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
    marginBottom: 12,
  },
  projectHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  projectHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  projectInfo: {
    flex: 1,
  },
  projectName: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  projectAddress: {
    color: '#666',
    fontSize: 14,
    marginBottom: 2,
  },
  projectType: {
    color: '#96D7FE',
    fontSize: 12,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  statusText: {
    color: '#000',
    fontSize: 12,
    fontWeight: 'bold',
  },
  progressSection: {
    marginTop: 8,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  progressLabel: {
    color: '#666',
    fontSize: 14,
  },
  progressPercent: {
    color: '#96D7FE',
    fontSize: 16,
    fontWeight: 'bold',
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: '#1a1a1a',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#96D7FE',
    borderRadius: 4,
  },
  projectDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  projectDetailText: {
    color: '#666',
    fontSize: 12,
  },
  referralCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
    marginBottom: 12,
  },
  referralHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  referralInfo: {
    flex: 1,
  },
  referralName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  referralPhone: {
    color: '#96D7FE',
    fontSize: 14,
    marginBottom: 2,
  },
  referralReferrer: {
    color: '#666',
    fontSize: 12,
  },
  referralStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  referralDetailCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
    marginBottom: 12,
  },
  referralDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  referralDetailInfo: {
    flex: 1,
  },
  referralDetailName: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  referralContactInfo: {
    marginBottom: 8,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  contactText: {
    color: '#96D7FE',
    fontSize: 14,
  },
  notesContainer: {
    backgroundColor: '#000',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  notesLabel: {
    color: '#96D7FE',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  referralNotes: {
    color: '#fff',
    fontSize: 12,
  },
  rewardBadge: {
    backgroundColor: 'rgba(74, 222, 128, 0.1)',
    borderWidth: 1,
    borderColor: '#4ade80',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  rewardText: {
    color: '#4ade80',
    fontSize: 16,
    fontWeight: 'bold',
  },
  statusManagement: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  statusManagementTitle: {
    color: '#96D7FE',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  statusButtonsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusManagementButton: {
    flex: 1,
    minWidth: '47%',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#333',
    backgroundColor: '#1a1a1a',
  },
  statusManagementButtonActive: {
    borderWidth: 2,
  },
  statusManagementButtonText: {
    color: '#666',
    fontSize: 13,
    fontWeight: 'bold',
  },
  statusManagementButtonTextActive: {
    color: '#000',
  },
  statusPending: {
    borderColor: '#fbbf24',
  },
  statusContacted: {
    borderColor: '#60a5fa',
  },
  statusSigned: {
    borderColor: '#a78bfa',
  },
  statusApproved: {
    borderColor: '#4ade80',
  },
  statusRejected: {
    borderColor: '#ef4444',
  },
  deleteButtonFull: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: '#ef4444',
  },
  deleteButtonText: {
    color: '#ef4444',
    fontSize: 13,
    fontWeight: 'bold',
  },
  timelineContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  timelineTitle: {
    color: '#96D7FE',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  timelineItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  timelineLabel: {
    color: '#666',
    fontSize: 12,
  },
  timelineDate: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
  },
  emptyStateText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateSubtext: {
    color: '#666',
    fontSize: 14,
    textAlign: 'center',
  },
  settingsCard: {
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
    marginBottom: 20,
  },
  settingsItem: {
    marginBottom: 16,
  },
  settingsLabel: {
    color: '#666',
    fontSize: 12,
    marginBottom: 4,
  },
  settingsValue: {
    color: '#fff',
    fontSize: 16,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: '#ef4444',
    padding: 16,
    borderRadius: 12,
  },
  logoutButtonText: {
    color: '#ef4444',
    fontSize: 16,
    fontWeight: 'bold',
  },
  bottomTabContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 20,
    paddingHorizontal: 16,
  },
  bottomTabBarBackground: {
    // Match the visual style of the bar but used for the background blur
    backgroundColor: 'rgba(20, 20, 20, 0.6)',
    borderRadius: 35,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(150, 215, 254, 0.4)',
    shadowColor: '#96D7FE',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 30,
    elevation: 15,
    overflow: 'hidden',
  },
  bottomTabBar: {
    flexDirection: 'row',
    backgroundColor: 'transparent',
    borderRadius: 35,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderWidth: 0,
    justifyContent: 'space-between',
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  bottomTabIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    position: 'relative',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  bottomTabIconActive: {
    backgroundColor: 'rgba(150, 215, 254, 0.95)',
    shadowColor: '#96D7FE',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.8,
    shadowRadius: 16,
    transform: [{ scale: 1.05 }],
  },
  bottomTabLabel: {
    fontSize: 11,
    color: '#888',
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  bottomTabLabelActive: {
    color: '#96D7FE',
    fontWeight: 'bold',
    textShadowColor: 'rgba(150, 215, 254, 0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  bottomTabBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#ff3b30',
    borderRadius: 12,
    minWidth: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderWidth: 2.5,
    borderColor: 'rgba(0, 0, 0, 0.9)',
    shadowColor: '#ff3b30',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
  },
  bottomTabBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
  },
});

export default ManagerDashboardScreen;
