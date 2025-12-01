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
  Image,
  Linking,
  Alert,
  Platform,
  TextInput,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { supabase } from '../services/supabase';
import * as Haptics from 'expo-haptics';
import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import { registerForPushNotifications, sendLocalNotification } from '../services/notificationService';
import Toast from 'react-native-toast-message';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BetterButton } from '../components/BetterButton';

import {
  BarChart3,
  CheckCircle2,
  Megaphone,
  LogOut,
  Phone,
  Mail,
  MessageCircle,
  Gift,
  MapPin,
  User,
} from 'lucide-react-native';

// Simple wrapper that disables pointer events for its children so touches pass to parent
const IconNoPointer = ({ children }: { children: React.ReactNode }) => (
  <View pointerEvents="none">{children}</View>
);

// Placeholder image for unresolved photos
const PLACEHOLDER = 'https://via.placeholder.com/800x600?text=No+Image';

export const HomeownerDashboard = ({ navigation }: any) => {
  const [homeowner, setHomeowner] = useState<any>(null);
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'stages' | 'updates' | 'more'>('overview');
  const [referrals, setReferrals] = useState<any[]>([]);
  const [referralForm, setReferralForm] = useState({
    name: '',
    phone: '',
    email: '',
    notes: '',
  });
  const [submittingReferral, setSubmittingReferral] = useState(false);

  // expand touch areas
  const hit = { top: 12, left: 12, right: 12, bottom: 12 };

  useEffect(() => {
    loadData();

    // Register for push notifications
    registerForPushNotifications();
  }, []);

  // Resolve various photo representations into an accessible URL.
  // Handles:
  // - http(s) URLs and data URIs
  // - objects with { url } or { path }
  // - JSON strings containing arrays
  // - Supabase storage paths (attempts common buckets)
  const resolvePhotoUrl = async (photo: any): Promise<string | null> => {
    if (!photo) return null;

    try {
      // If object with url or path
      if (typeof photo === 'object') {
        if (photo.url && typeof photo.url === 'string') return photo.url;
        if (photo.path && typeof photo.path === 'string') {
          const path = photo.path;
          const buckets = ['project-photos', 'photos', 'public'];
          for (const bucket of buckets) {
            try {
              const { data } = supabase.storage.from(bucket).getPublicUrl(path);
              if (data?.publicUrl) return data.publicUrl;
            } catch {
              // ignore and try next bucket
            }
          }
          return null;
        }
      }

      // string handling
      if (typeof photo === 'string') {
        const str = photo.trim();

        // direct url or data uri
        if (str.startsWith('http://') || str.startsWith('https://') || str.startsWith('data:')) {
          return str;
        }

        // JSON string
        if ((str.startsWith('[') || str.startsWith('{')) && (str.includes('http') || str.includes('/'))) {
          try {
            const parsed = JSON.parse(str);
            if (Array.isArray(parsed) && parsed.length > 0) {
              return await resolvePhotoUrl(parsed[0]);
            }
            if (typeof parsed === 'string') return await resolvePhotoUrl(parsed);
            if (typeof parsed === 'object') return await resolvePhotoUrl(parsed);
          } catch {
            // not JSON, continue
          }
        }

        // treat as storage path -> try buckets
        const buckets = ['project-photos', 'photos', 'public'];
        for (const bucket of buckets) {
          try {
            const { data } = supabase.storage.from(bucket).getPublicUrl(str);
            if (data?.publicUrl) return data.publicUrl;
          } catch {
            // continue
          }
        }

        // unresolved string
        return null;
      }
    } catch (err) {
      console.warn('resolvePhotoUrl error', err);
    }

    return null;
  };

  const normalizeProject = async (projectData: any) => {
    if (!projectData) return projectData;
    const normalized = { ...projectData };

    // stages
    if (typeof normalized.stages === 'string') {
      try {
        normalized.stages = JSON.parse(normalized.stages);
      } catch {
        normalized.stages = normalized.stages ? [normalized.stages] : [];
      }
    } else {
      normalized.stages = normalized.stages || [];
    }

    // photos
    let rawPhotos: any[] = [];
    if (!normalized.photos) {
      rawPhotos = [];
    } else if (typeof normalized.photos === 'string') {
      try {
        const parsed = JSON.parse(normalized.photos);
        rawPhotos = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        rawPhotos = [normalized.photos];
      }
    } else if (Array.isArray(normalized.photos)) {
      rawPhotos = normalized.photos;
    } else {
      rawPhotos = [normalized.photos];
    }

    const resolved = await Promise.all(rawPhotos.map((p) => resolvePhotoUrl(p)));
    normalized.photos = resolved.map((r) => r || PLACEHOLDER);

    // scope
    if (typeof normalized.scope === 'string') {
      try {
        normalized.scope = JSON.parse(normalized.scope);
      } catch {
        normalized.scope = normalized.scope ? [normalized.scope] : [];
      }
    } else {
      normalized.scope = normalized.scope || [];
    }

    return normalized;
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      console.log('🔍 Getting session from AsyncStorage...');

      const sessionData = await AsyncStorage.getItem('homeownerSession');

      if (!sessionData) {
        console.log('❌ No session data found');
        navigation.replace('HomeownerLogin');
        return;
      }

      const homeownerData = JSON.parse(sessionData);
      console.log('✅ Session found:', homeownerData.name);
      setHomeowner(homeownerData);

      if (homeownerData.project_id) {
        console.log('📊 Loading project...');

        const { data: projectData, error: projectError } = await supabase
          .from('projects')
          .select('*')
          .eq('id', homeownerData.project_id)
          .single();

        if (projectError) {
          console.error('❌ Project error:', projectError);
        } else {
          console.log('✅ Project loaded!');

          const normalized = await normalizeProject(projectData);

          console.log('📢 Loading project updates from project_updates table...');
          const { data: updatesData, error: updatesError } = await supabase
            .from('project_updates')
            .select('*')
            .eq('project_id', homeownerData.project_id)
            .order('date', { ascending: false });

          if (!updatesError && updatesData) {
            console.log('✅ Updates loaded:', updatesData.length);

            // Resolve any photo references in updates (storage paths, JSON strings, etc.)
            const resolvedUpdates = await Promise.all(
              updatesData.map(async (u: any) => {
                try {
                  if (!u.photos) return { ...u, photos: [] };

                  let rawPhotos: any[] = [];
                  if (typeof u.photos === 'string') {
                    try {
                      const parsed = JSON.parse(u.photos);
                      rawPhotos = Array.isArray(parsed) ? parsed : [parsed];
                    } catch {
                      rawPhotos = [u.photos];
                    }
                  } else if (Array.isArray(u.photos)) {
                    rawPhotos = u.photos;
                  } else {
                    rawPhotos = [u.photos];
                  }

                  const resolved = await Promise.all(rawPhotos.map((p) => resolvePhotoUrl(p)));
                  return { ...u, photos: resolved.map((r) => r || PLACEHOLDER) };
                } catch (err) {
                  console.warn('Failed to resolve update photos', err);
                  return { ...u, photos: [] };
                }
              })
            );

            normalized.updates = resolvedUpdates;
            // Debug: log resolved photo URLs for homeowner view
            try {
              console.log('[HomeownerDashboard] resolved update photos:', resolvedUpdates.map((u: any) => u.photos));
            } catch (e) {
              console.warn('[HomeownerDashboard] failed to log resolved updates', e);
            }
          } else {
            console.log('⚠️ No updates found');
            normalized.updates = [];
          }

          if (normalized.manager_id) {
            console.log('👤 Loading manager info from managers table...');
            const { data: managerData, error: managerError } = await supabase
              .from('managers')
              .select('*')
              .eq('id', normalized.manager_id)
              .single();

            if (!managerError && managerData) {
              normalized.manager_name = managerData.name;
              normalized.manager_email = managerData.email;
              normalized.manager_phone = managerData.phone;
              normalized.manager_photo = managerData.photo;
            } else {
              normalized.manager_name = normalized.project_manager;
            }
          } else {
            normalized.manager_name = normalized.project_manager;
          }

          setProject(normalized);
        }
      }

      console.log('🎁 Loading referrals...');
      const { data: referralsData } = await supabase
        .from('referrals')
        .select('*')
        .eq('referrer_id', homeownerData.id)
        .order('created_at', { ascending: false });

      setReferrals(referralsData || []);
      console.log('✅ All data loaded!');
    } catch (err: any) {
      console.error('❌ Error:', err);
      setError(err?.message || 'Error loading data');
    } finally {
      setLoading(false);
    }
  };

  // subscribeToProjectUpdates left as in original; you can add real-time update handlers here if needed
  const subscribeToProjectUpdates = (projectId: string) => {
    const projectChannel = supabase
      .channel(`project-${projectId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'projects',
        filter: `id=eq.${projectId}`
      }, async (payload) => {
        console.log('🔄 Project updated');

        const updatedProject = payload.new;
        const normalized = await normalizeProject(updatedProject);

        setProject(prev => ({
          ...normalized,
          manager_name: prev?.manager_name,
          manager_email: prev?.manager_email,
          manager_phone: prev?.manager_phone,
          manager_photo: prev?.manager_photo,
          updates: prev?.updates || [],
        }));

        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        await sendLocalNotification(
          '🎉 Project Updated!',
          `Progress: ${normalized.progress}% - Status: ${normalized.status}`,
          { type: 'project_update', projectId }
        );

        Toast.show({
          type: 'success',
          text1: 'Project Updated! 🎉',
          text2: `Progress: ${normalized.progress}%`,
          position: 'top',
          visibilityTime: 3000,
        });
      })
      .subscribe();

    const updatesChannel = supabase
      .channel(`updates-${projectId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'project_updates',
        filter: `project_id=eq.${projectId}`
      }, async (payload) => {
        console.log('🔄 New update posted!');

        const { data: updatesData } = await supabase
          .from('project_updates')
          .select('*')
          .eq('project_id', projectId)
          .order('date', { ascending: false });

        if (updatesData) {
          // Resolve photos for each update before updating state
          const resolvedUpdates = await Promise.all(
            updatesData.map(async (u: any) => {
              try {
                if (!u.photos) return { ...u, photos: [] };

                let rawPhotos: any[] = [];
                if (typeof u.photos === 'string') {
                  try {
                    const parsed = JSON.parse(u.photos);
                    rawPhotos = Array.isArray(parsed) ? parsed : [parsed];
                  } catch {
                    rawPhotos = [u.photos];
                  }
                } else if (Array.isArray(u.photos)) {
                  rawPhotos = u.photos;
                } else {
                  rawPhotos = [u.photos];
                }

                const resolved = await Promise.all(rawPhotos.map((p) => resolvePhotoUrl(p)));
                return { ...u, photos: resolved.map((r) => r || PLACEHOLDER) };
              } catch (err) {
                console.warn('Failed to resolve update photos', err);
                return { ...u, photos: [] };
              }
            })
          );

          setProject((prev) => ({
            ...prev,
            updates: resolvedUpdates,
          }));

          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

          const newUpdate = payload.new;

          await sendLocalNotification(
            '📢 New Project Update!',
            newUpdate.title,
            { type: 'update', projectId, updateId: newUpdate.id }
          );

          Toast.show({
            type: 'info',
            text1: '📢 New Update!',
            text2: newUpdate.title,
            position: 'top',
            visibilityTime: 4000,
          });
        }
      })
      .subscribe();

    return () => {
      projectChannel.unsubscribe();
      updatesChannel.unsubscribe();
    };
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);

    Toast.show({
      type: 'success',
      text1: 'Refreshed! ✨',
      text2: 'Your data has been updated',
      position: 'top',
      visibilityTime: 2000,
    });
  };

  const handleLogout = async () => {
    await AsyncStorage.removeItem('homeownerSession');
    navigation.replace('Welcome');
  };

    const handleSubmitReferral = async () => {
      const name = (referralForm.name || '').trim();
      const phone = (referralForm.phone || '').trim();
      const referredEmail = (referralForm.email || '').trim();
      const notes = (referralForm.notes || '').trim();

      if (!name || !phone) {
        Toast.show({
          type: 'error',
          text1: 'Missing Information',
          text2: "Please enter the friend's name and phone number.",
          position: 'top',
        });
        return;
      }

      if (!homeowner) {
        Toast.show({
          type: 'error',
          text1: 'Not Signed In',
          text2: 'Please sign in again and try.',
          position: 'top',
        });
        return;
      }

      const referrerEmail =
        homeowner?.email ||
        homeowner?.email_address ||
        homeowner?.user?.email ||
        homeowner?.contact?.email ||
        '';

      if (!referrerEmail) {
        Toast.show({
          type: 'error',
          text1: 'Profile Required',
          text2: 'Please add your email to your account before submitting referrals.',
          position: 'top',
        });
        return;
      }

      const referrerProjectId = project?.id || homeowner?.project_id || null;
      if (!referrerProjectId) {
        Toast.show({
          type: 'error',
          text1: 'Project Required',
          text2: 'We need your project ID to submit a referral. Please ensure your account is linked to a project.',
          position: 'top',
        });
        return;
      }

      setSubmittingReferral(true);

      try {
        const payload = {
          referrer_id: homeowner.id,
          referrer_name: homeowner.name,
          referrer_email: referrerEmail,
          referrer_project_id: referrerProjectId,
          referred_name: name,
          referred_phone: phone,
          referred_email: referredEmail || null,
          notes: notes || null,
          status: 'pending',
          manager_id: project?.manager_id || null,
        };

        const { error } = await supabase.from('referrals').insert(payload);

        if (error) {
          console.error('Referral insert error', error);
          throw error;
        }

        // Success: refresh the entire dashboard state (safer than partial updates)
        console.log('Referral submitted — reloading dashboard');
        await loadData(); // re-normalizes project, photos, stages, updates, referrals

        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        await sendLocalNotification(
          '✈️ Referral Submitted!',
          `${name} has been referred successfully`,
          { type: 'referral' }
        );

        Toast.show({
          type: 'success',
          text1: 'Success! 🎉',
          text2: 'Your referral has been submitted!',
          position: 'top',
          visibilityTime: 3000,
        });

        setReferralForm({ name: '', phone: '', email: '', notes: '' });
      } catch (err: any) {
        // extra logging to help catch render-crash causes
        console.error('handleSubmitReferral error', err);
        if (err?.message) console.error('error.message:', err.message);
        if (err?.details) console.error('error.details:', err.details);

        Toast.show({
          type: 'error',
          text1: 'Error',
          text2: err?.message || 'Failed to submit referral',
          position: 'top',
        });
      } finally {
        setSubmittingReferral(false);
      }
    };

  // Note: photo gallery removed — downloads handled from updates if needed

  const calculateRewardProgress = () => {
    const approvedCount = referrals.filter(r => r.status === 'approved').length;
    const cyclePosition = approvedCount % 5;
    const totalEarned = referrals.filter(r => r.status === 'approved').reduce((sum, r) => sum + (parseFloat(r.reward_amount) || 0), 0);
    return { current: cyclePosition, total: 5, approvedCount, totalEarned, nextReward: cyclePosition === 4 ? 400 : 200 };
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#96D7FE" />
          <Text style={styles.loadingText}>Loading your project...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!homeowner) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.errorText}>No session found</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => navigation.replace('HomeownerLogin')}>
            <Text style={styles.retryButtonText}>Go to Login</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const rewardProgress = calculateRewardProgress();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Welcome back,</Text>
          <Text style={styles.name}>{homeowner.name}!</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton} hitSlop={hit}>
          <IconNoPointer>
            <LogOut size={20} color="#96D7FE" strokeWidth={2.5} />
          </IconNoPointer>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#96D7FE" />}
        keyboardShouldPersistTaps="handled"
      >
        {activeTab === 'overview' && (
          <View style={styles.tabContent}>
            {project ? (
              <>
                <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.projectCard}>
                  <View style={styles.projectCardHeader}>
                    <View style={styles.projectCardTitle}>
                      <Text style={styles.projectType}>{project.project_type}</Text>
                      <View style={styles.projectAddress}>
                        <IconNoPointer>
                          <MapPin size={14} color="#666" strokeWidth={2} />
                        </IconNoPointer>
                        <Text style={styles.addressText}>{project.address}</Text>
                      </View>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: '#96D7FE' }]}>
                      <Text style={styles.statusText}>{project.status}</Text>
                    </View>
                  </View>
                  <View style={styles.progressSection}>
                    <View style={styles.progressHeader}>
                      <Text style={styles.progressLabel}>Overall Progress</Text>
                      <Text style={styles.progressPercent}>{project.progress}%</Text>
                    </View>
                    <View style={styles.progressBarContainer}>
                      <LinearGradient colors={['#96D7FE', '#7bc5ec']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.progressBar, { width: `${project.progress}%` }]} />
                    </View>
                  </View>
                  <View style={styles.projectStats}>
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Start Date</Text>
                      <Text style={styles.statValue}>{project.start_date ? new Date(project.start_date).toLocaleDateString() : '—'}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Est. Completion</Text>
                      <Text style={styles.statValue}>{project.estimated_completion ? new Date(project.estimated_completion).toLocaleDateString() : '—'}</Text>
                    </View>
                  </View>
                  <View style={styles.projectStats}>
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Budget</Text>
                      <Text style={styles.statValue}>{project.budget ? `$${project.budget.toLocaleString()}` : '—'}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Project Manager</Text>
                      <Text style={styles.statValue}>{project.manager_name || project.project_manager || 'Project Manager'}</Text>
                    </View>
                  </View>
                </LinearGradient>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Your Project Manager</Text>
                  <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.managerCard}>
                    <View style={styles.managerInfo}>
                      {project.manager_photo ? (
                        <IconNoPointer>
                          <Image source={{ uri: project.manager_photo }} style={styles.managerAvatarImage} />
                        </IconNoPointer>
                      ) : (
                        <View style={styles.managerAvatar}>
                          <IconNoPointer>
                            <User size={32} color="#96D7FE" strokeWidth={2} />
                          </IconNoPointer>
                        </View>
                      )}
                      <View style={styles.managerDetails}>
                        <Text style={styles.managerName}>
                          {project.manager_name || project.project_manager || 'Project Manager'}
                        </Text>
                        <Text style={styles.managerRole}>Project Manager</Text>
                      </View>
                    </View>
                    <View style={styles.contactButtons}>
                      <TouchableOpacity
                        style={styles.contactButton}
                        onPress={() => project.manager_phone && Linking.openURL(`tel:${project.manager_phone}`)}
                        disabled={!project.manager_phone}
                        hitSlop={hit}
                      >
                        <IconNoPointer>
                          <Phone size={20} color={project.manager_phone ? "#96D7FE" : "#666"} strokeWidth={2.5} />
                        </IconNoPointer>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.contactButton}
                        onPress={() => project.manager_phone && Linking.openURL(`sms:${project.manager_phone}`)}
                        disabled={!project.manager_phone}
                        hitSlop={hit}
                      >
                        <IconNoPointer>
                          <MessageCircle size={20} color={project.manager_phone ? "#96D7FE" : "#666"} strokeWidth={2.5} />
                        </IconNoPointer>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.contactButton}
                        onPress={() => project.manager_email && Linking.openURL(`mailto:${project.manager_email}`)}
                        disabled={!project.manager_email}
                        hitSlop={hit}
                      >
                        <IconNoPointer>
                          <Mail size={20} color={project.manager_email ? "#96D7FE" : "#666"} strokeWidth={2.5} />
                        </IconNoPointer>
                      </TouchableOpacity>
                    </View>
                  </LinearGradient>
                </View>

                {project.scope && project.scope.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>What We're Doing</Text>
                    <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.scopeCard}>
                      {project.scope.map((item: string, index: number) => (
                        <View key={index} style={styles.scopeItem}>
                          <View style={styles.scopeBullet}>
                            <IconNoPointer>
                              <CheckCircle2 size={16} color="#96D7FE" strokeWidth={2.5} />
                            </IconNoPointer>
                          </View>
                          <Text style={styles.scopeText}>{item}</Text>
                        </View>
                      ))}
                    </LinearGradient>
                  </View>
                )}
              </>
            ) : (
              <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.noProjectCard}>
                <IconNoPointer>
                  <BarChart3 size={48} color="#666" strokeWidth={2} />
                </IconNoPointer>
                <Text style={styles.noProjectTitle}>No Project Yet</Text>
                <Text style={styles.noProjectText}>Your project will appear here once created.</Text>
              </LinearGradient>
            )}
          </View>
        )}

        {activeTab === 'stages' && (
          <View style={styles.tabContent}>
            {/* Progress Bar */}
            {project && (
              <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.stagesProgressCard}>
                <View style={styles.stagesProgressHeader}>
                  <Text style={styles.stagesProgressLabel}>Overall Progress</Text>
                  <Text style={styles.stagesProgressPercent}>{project.progress}%</Text>
                </View>
                <View style={styles.progressBarContainer}>
                  <LinearGradient
                    colors={['#96D7FE', '#7bc5ec']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.progressBar, { width: `${project.progress}%` }]}
                  />
                </View>
                <Text style={styles.stagesProgressSubtext}>
                  {project.stages?.filter((s: any) => s.completed).length || 0} of {project.stages?.length || 0} stages completed
                </Text>
              </LinearGradient>
            )}

            <Text style={styles.sectionTitle}>Project Stages</Text>
            {project?.stages && project.stages.length > 0 ? (
              project.stages.map((stage: any, index: number) => (
                <LinearGradient key={index} colors={stage.completed ? ['#0a3d0a', '#051f05'] : ['#1a1a1a', '#0a0a0a']} style={styles.stageCard}>
                  <View style={styles.stageHeader}>
                    <View style={styles.stageNumber}>
                      {stage.completed ? <IconNoPointer><CheckCircle2 size={24} color="#4ade80" strokeWidth={2.5} /></IconNoPointer> : <Text style={styles.stageNumberText}>{index + 1}</Text>}
                    </View>
                    <View style={styles.stageInfo}>
                      <Text style={[styles.stageName, stage.completed && styles.stageNameCompleted]}>{stage.name}</Text>
                      {stage.completed && stage.completedDate && <Text style={styles.stageDate}>Completed: {new Date(stage.completedDate).toLocaleDateString()}</Text>}
                    </View>
                  </View>
                </LinearGradient>
              ))
            ) : (
              <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.emptyCard}>
                <Text style={styles.emptyText}>No stages available</Text>
              </LinearGradient>
            )}
          </View>
        )}

        {/* Photos tab intentionally removed — photos are supplied via Manager updates */}

        {activeTab === 'updates' && (
          <View style={styles.tabContent}>
            <Text style={styles.sectionTitle}>Project Updates ({project?.updates?.length || 0})</Text>
            {project?.updates && project.updates.length > 0 ? (
              project.updates.map((update: any, index: number) => (
                <LinearGradient key={index} colors={['#1a1a1a', '#0a0a0a']} style={styles.updateCard}>
                  <View style={styles.updateHeader}>
                    <View style={styles.updateIcon}>
                      <IconNoPointer>
                        <Megaphone size={20} color="#96D7FE" strokeWidth={2.5} />
                      </IconNoPointer>
                    </View>
                    <View style={styles.updateInfo}>
                      <Text style={styles.updateTitle}>{update.title}</Text>
                      <Text style={styles.updateMeta}>
                        {new Date(update.date).toLocaleDateString()} - {update.author}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.updateDescription}>{update.description}</Text>
                  {update.photos && update.photos.length > 0 && (
                    <ScrollView horizontal style={styles.updatePhotos} showsHorizontalScrollIndicator={false}>
                      {update.photos.map((photo: string, i: number) => (
                        <IconNoPointer key={i}>
                          <Image source={{ uri: photo }} style={styles.updatePhoto} />
                        </IconNoPointer>
                      ))}
                    </ScrollView>
                  )}
                </LinearGradient>
              ))
            ) : (
              <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.emptyCard}>
                <IconNoPointer>
                  <Megaphone size={48} color="#666" strokeWidth={2} />
                </IconNoPointer>
                <Text style={styles.emptyText}>No updates yet</Text>
              </LinearGradient>
            )}
          </View>
        )}

        {activeTab === 'more' && (
          <View style={styles.tabContent}>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your Referral Rewards</Text>
              <View style={styles.rewardStatsGrid}>
                <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.rewardStatCard}>
                  <Text style={styles.rewardStatValue}>${rewardProgress.totalEarned}</Text>
                  <Text style={styles.rewardStatLabel}>Total Earned</Text>
                </LinearGradient>
                <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.rewardStatCard}>
                  <Text style={styles.rewardStatValue}>{rewardProgress.approvedCount}</Text>
                  <Text style={styles.rewardStatLabel}>Approved Referrals</Text>
                </LinearGradient>
              </View>

              <LinearGradient colors={['#0a1a2a', '#051020']} style={styles.iceCubeCard}>
                <Text style={styles.iceCubeTitle}>Each Ice Cube is $200</Text>

                <View style={styles.iceCubeGrid}>
                  {[0, 1, 2, 3].map((i) => {
                    const revealed = i < rewardProgress.current;
                    return (
                      <View key={i} style={styles.iceCubeContainer}>
                        <View style={styles.iceCubeWrapper}>
                          <View style={[styles.iceCube, revealed && styles.iceCubeFilled]}>
                            <Text style={styles.iceCubeEmoji}>🧊</Text>
                          </View>

                          {!revealed && (
                            <BlurView intensity={60} tint="dark" style={styles.cubeBlur} pointerEvents="none">
                              <Text style={styles.cubeLock}>🔒</Text>
                            </BlurView>
                          )}
                        </View>

                        <Text style={styles.iceCubeValue}>$200</Text>
                      </View>
                    );
                  })}
                </View>

                <View style={styles.iglooContainer}>
                  <View style={styles.iglooWrapper}>
                    <View style={[styles.igloo, rewardProgress.current === 4 && styles.iglooFilled]}>
                      <Text style={styles.iglooEmoji}>🏔️</Text>
                    </View>

                    {rewardProgress.current !== 4 && (
                      <BlurView intensity={60} tint="dark" style={styles.iglooBlur} pointerEvents="none">
                        <Text style={styles.cubeLock}>🔒</Text>
                      </BlurView>
                    )}
                  </View>

                  <Text style={styles.iglooValue}>$400</Text>
                </View>

                <Text style={styles.iceCubeProgress}>{5 - rewardProgress.current} more ice cubes to unlock the igloo!</Text>
              </LinearGradient>

              <LinearGradient colors={['#1a1a1a', '#0a0a0a']} style={styles.referralForm}>
                <View style={styles.referralFormHeader}>
                  <IconNoPointer>
                    <Gift size={24} color="#96D7FE" strokeWidth={2.5} />
                  </IconNoPointer>
                  <Text style={styles.referralFormTitle}>Refer a Friend</Text>
                </View>
                <Text style={styles.referralFormSubtitle}>Know someone who needs roofing work? Earn $200 per approved referral, and $400 on your 5th!</Text>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Friend's Name *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="John Smith"
                    placeholderTextColor="#666"
                    value={referralForm.name}
                    onChangeText={(text) => setReferralForm({ ...referralForm, name: text })}
                    returnKeyType="next"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Friend's Phone Number *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="+1 (907) 555-1234"
                    placeholderTextColor="#666"
                    keyboardType="phone-pad"
                    value={referralForm.phone}
                    onChangeText={(text) => setReferralForm({ ...referralForm, phone: text })}
                    returnKeyType="next"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Friend's Email (Optional)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="john@example.com"
                    placeholderTextColor="#666"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={referralForm.email}
                    onChangeText={(text) => setReferralForm({ ...referralForm, email: text })}
                    returnKeyType="done"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Notes (Optional)</Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    placeholder="Any details about their roofing needs..."
                    placeholderTextColor="#666"
                    multiline
                    numberOfLines={3}
                    value={referralForm.notes}
                    onChangeText={(text) => setReferralForm({ ...referralForm, notes: text })}
                  />
                </View>

                <TouchableOpacity
                  style={[styles.submitReferralButton, submittingReferral && styles.submitReferralButtonDisabled]}
                  onPress={handleSubmitReferral}
                  disabled={submittingReferral}
                  hitSlop={hit}
                >
                  {submittingReferral ? <ActivityIndicator color="#000" /> : <Text style={styles.submitReferralText}>✈️ Submit Referral</Text>}
                </TouchableOpacity>

                <View style={styles.rewardStructure}>
                  <Text style={styles.rewardStructureTitle}>💰 Reward Structure:</Text>
                  <Text style={styles.rewardStructureText}>• Ice Cubes 1-4: $200 each 🧊</Text>
                  <Text style={styles.rewardStructureText}>• 5th Referral: $400 igloo! 🏔️</Text>
                  <Text style={styles.rewardStructureText}>• Then resets: Next 1-4 at $200, 5th at $400</Text>
                </View>
              </LinearGradient>

              {referrals.length > 0 && (
                <View style={styles.referralsList}>
                  <View style={styles.referralsListHeader}>
                    <Text style={styles.sectionTitle}>Your Referrals</Text>
                    <View style={styles.referralsBadge}>
                      <Text style={styles.referralsBadgeText}>{referrals.length}</Text>
                    </View>
                  </View>
                  {referrals.map((referral) => (
                    <LinearGradient key={referral.id} colors={['#1a1a1a', '#0a0a0a']} style={styles.referralCard}>
                      <View style={styles.referralCardHeader}>
                        <View>
                          <Text style={styles.referralName}>{referral.referred_name}</Text>
                          <Text style={styles.referralPhone}>{referral.referred_phone}</Text>
                          <Text style={styles.referralDate}>Submitted: {new Date(referral.created_at).toLocaleDateString()}</Text>
                        </View>
                        <View style={[styles.referralStatusBadge, { backgroundColor: referral.status === 'approved' ? '#4ade80' : '#fbbf24' }]}>
                          <Text style={styles.referralStatusText}>{referral.status.charAt(0).toUpperCase() + referral.status.slice(1)}</Text>
                        </View>
                      </View>
                      {referral.status === 'approved' && referral.reward_amount > 0 && (
                        <View style={styles.referralReward}>
                          <Text style={styles.referralRewardText}>💰 ${referral.reward_amount}</Text>
                        </View>
                      )}
                      <View style={styles.referralTimeline}>
                        <View style={[styles.timelineStep, styles.timelineStepActive]}>
                          <View style={[styles.timelineDot, { backgroundColor: '#96D7FE' }]} />
                          <Text style={[styles.timelineLabel, { color: '#96D7FE' }]}>Submitted</Text>
                        </View>
                        <View style={[styles.timelineLine, ['contacted', 'signed', 'approved'].includes(referral.status) && { backgroundColor: '#96D7FE' }]} />
                        <View style={[styles.timelineStep, ['contacted', 'signed', 'approved'].includes(referral.status) && styles.timelineStepActive]}>
                          <View style={[styles.timelineDot, ['contacted', 'signed', 'approved'].includes(referral.status) && { backgroundColor: '#96D7FE' }]} />
                          <Text style={[styles.timelineLabel, ['contacted', 'signed', 'approved'].includes(referral.status) && { color: '#96D7FE' }]}>Contacted</Text>
                        </View>
                        <View style={[styles.timelineLine, ['signed', 'approved'].includes(referral.status) && { backgroundColor: '#96D7FE' }]} />
                        <View style={[styles.timelineStep, ['signed', 'approved'].includes(referral.status) && styles.timelineStepActive]}>
                          <View style={[styles.timelineDot, ['signed', 'approved'].includes(referral.status) && { backgroundColor: '#4ade80' }]} />
                          <Text style={[styles.timelineLabel, ['signed', 'approved'].includes(referral.status) && { color: '#4ade80' }]}>Signed</Text>
                        </View>
                        <View style={[styles.timelineLine, referral.status === 'approved' && { backgroundColor: '#4ade80' }]} />
                        <View style={[styles.timelineStep, referral.status === 'approved' && styles.timelineStepActive]}>
                          <View style={[styles.timelineDot, referral.status === 'approved' && { backgroundColor: '#4ade80' }]} />
                          <Text style={[styles.timelineLabel, referral.status === 'approved' && { color: '#4ade80' }]}>Approved</Text>
                        </View>
                      </View>
                    </LinearGradient>
                  ))}
                </View>
              )}

              <LinearGradient colors={['#2a2a0a', '#1a1a05']} style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <Text style={styles.reviewEmoji}>⭐</Text>
                  <Text style={styles.reviewTitle}>Leave Us a Review</Text>
                </View>
                <Text style={styles.reviewSubtitle}>Your feedback helps us improve and helps other homeowners make informed decisions.</Text>
                <View style={styles.reviewButtons}>
                  <TouchableOpacity style={styles.reviewButton} hitSlop={hit}>
                    <View style={styles.reviewButtonIcon}>
                      <Text style={styles.reviewButtonEmoji}>G</Text>
                    </View>
                    <Text style={styles.reviewButtonText}>Google</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.reviewButton} hitSlop={hit}>
                    <View style={styles.reviewButtonIcon}>
                      <Text style={styles.reviewButtonEmoji}>f</Text>
                    </View>
                    <Text style={styles.reviewButtonText}>Facebook</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.reviewButton} hitSlop={hit}>
                    <View style={styles.reviewButtonIcon}>
                      <Text style={styles.reviewButtonEmoji}>Y</Text>
                    </View>
                    <Text style={styles.reviewButtonText}>Yelp</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.reviewFooter}>💙 Thank you for choosing Arctic Roofing!</Text>
              </LinearGradient>
            </View>
          </View>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* bottom tab: Blur background is separate (pointerEvents="none"), buttons sit in a foreground view */}
      <View style={styles.bottomTabBar}>
        <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={styles.bottomTabInner}>
          <TouchableOpacity style={styles.bottomTab} onPress={() => setActiveTab('overview')} hitSlop={hit}>
            <View style={[styles.bottomTabIcon, activeTab === 'overview' && styles.bottomTabIconActive]}>
              <IconNoPointer>
                <BarChart3 size={24} color={activeTab === 'overview' ? '#000' : '#96D7FE'} strokeWidth={2.5} />
              </IconNoPointer>
            </View>
            <Text style={[styles.bottomTabLabel, activeTab === 'overview' && styles.bottomTabLabelActive]}>Overview</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.bottomTab} onPress={() => setActiveTab('stages')} hitSlop={hit}>
            <View style={[styles.bottomTabIcon, activeTab === 'stages' && styles.bottomTabIconActive]}>
              <IconNoPointer>
                <CheckCircle2 size={24} color={activeTab === 'stages' ? '#000' : '#96D7FE'} strokeWidth={2.5} />
              </IconNoPointer>
              {project?.stages?.filter((s: any) => !s.completed).length > 0 && (
                <View style={styles.bottomTabBadge}>
                  <Text style={styles.bottomTabBadgeText}>{project.stages.filter((s: any) => !s.completed).length}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.bottomTabLabel, activeTab === 'stages' && styles.bottomTabLabelActive]}>Stages</Text>
          </TouchableOpacity>

          {/* Photos button removed */}

          <TouchableOpacity style={styles.bottomTab} onPress={() => setActiveTab('updates')} hitSlop={hit}>
            <View style={[styles.bottomTabIcon, activeTab === 'updates' && styles.bottomTabIconActive]}>
              <IconNoPointer>
                <Megaphone size={24} color={activeTab === 'updates' ? '#000' : '#96D7FE'} strokeWidth={2.5} />
              </IconNoPointer>
              {project?.updates && project.updates.length > 0 && (
                <View style={styles.bottomTabBadge}>
                  <Text style={styles.bottomTabBadgeText}>{project.updates.length}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.bottomTabLabel, activeTab === 'updates' && styles.bottomTabLabelActive]}>Updates</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.bottomTab} onPress={() => setActiveTab('more')} hitSlop={hit}>
            <View style={[styles.bottomTabIcon, activeTab === 'more' && styles.bottomTabIconActive]}>
              <IconNoPointer>
                <Gift size={24} color={activeTab === 'more' ? '#000' : '#96D7FE'} strokeWidth={2.5} />
              </IconNoPointer>
              {referrals.filter(r => r.status === 'approved').length > 0 && (
                <View style={styles.bottomTabBadge}>
                  <Text style={styles.bottomTabBadgeText}>{referrals.filter(r => r.status === 'approved').length}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.bottomTabLabel, activeTab === 'more' && styles.bottomTabLabelActive]}>More</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  loadingText: { color: '#96D7FE', marginTop: 16, fontSize: 16 },
  errorText: { color: '#ef4444', textAlign: 'center', marginBottom: 12 },
  retryButton: { backgroundColor: '#96D7FE', padding: 12, borderRadius: 8, alignItems: 'center' },
  retryButtonText: { color: '#000', fontWeight: 'bold' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 10 },
  greeting: { color: '#666', fontSize: 14 },
  name: { color: '#fff', fontSize: 24, fontWeight: 'bold' },
  logoutButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#333', justifyContent: 'center', alignItems: 'center' },
  scrollView: { flex: 1 },
  tabContent: { padding: 20, paddingBottom: 0 },
  section: { marginBottom: 20 },
  sectionTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 12 },
  projectCard: { padding: 20, borderRadius: 16, borderWidth: 1, borderColor: '#333', marginBottom: 20 },
  projectCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  projectCardTitle: { flex: 1 },
  projectType: { color: '#fff', fontSize: 20, fontWeight: 'bold', marginBottom: 8 },
  projectAddress: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  addressText: { color: '#666', fontSize: 13 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  statusText: { color: '#000', fontSize: 12, fontWeight: 'bold' },
  progressSection: { marginBottom: 16 },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  progressLabel: { color: '#666', fontSize: 13 },
  progressPercent: { color: '#96D7FE', fontSize: 20, fontWeight: 'bold' },
  progressBarContainer: { height: 8, backgroundColor: '#1a1a1a', borderRadius: 4, overflow: 'hidden' },
  progressBar: { height: '100%', borderRadius: 4 },
  projectStats: { flexDirection: 'row', paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#333' },
  statItem: { flex: 1 },
  statLabel: { color: '#666', fontSize: 11, marginBottom: 4 },
  statValue: { color: '#fff', fontSize: 13, fontWeight: '600' },
  statDivider: { width: 1, backgroundColor: '#333', marginHorizontal: 12 },
  scopeCard: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#333' },
  scopeItem: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  scopeBullet: { marginRight: 12, marginTop: 2 },
  scopeText: { flex: 1, color: '#ccc', fontSize: 14, lineHeight: 20 },
  managerCard: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#333' },
  managerInfo: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  managerAvatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#1a1a1a', borderWidth: 2, borderColor: '#96D7FE', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  managerAvatarImage: { width: 56, height: 56, borderRadius: 28, marginRight: 12, borderWidth: 2, borderColor: '#96D7FE' },
  managerDetails: { flex: 1 },
  managerName: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 4 },
  managerRole: { color: '#96D7FE', fontSize: 14 },
  contactButtons: { flexDirection: 'row', gap: 12 },
  contactButton: { flex: 1, height: 48, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#96D7FE', borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  noProjectCard: { padding: 40, borderRadius: 16, borderWidth: 1, borderColor: '#333', alignItems: 'center' },
  noProjectTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginTop: 16, marginBottom: 8 },
  noProjectText: { color: '#666', fontSize: 14, textAlign: 'center' },
  stageCard: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#333', marginBottom: 12 },
  stageHeader: { flexDirection: 'row', alignItems: 'center' },
  stageNumber: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1a1a1a', borderWidth: 2, borderColor: '#333', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  stageNumberText: { color: '#666', fontSize: 16, fontWeight: 'bold' },
  stageInfo: { flex: 1 },
  stageName: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 4 },
  stageNameCompleted: { color: '#4ade80' },
  stageDate: { color: '#4ade80', fontSize: 12 },
  photosHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  downloadAllButton: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#96D7FE', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  downloadAllText: { color: '#000', fontSize: 12, fontWeight: 'bold' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  photoItem: { width: '48%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', position: 'relative' },
  photoImage: { width: '100%', height: '100%' },
  photoNumber: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0, 0, 0, 0.7)', justifyContent: 'center', alignItems: 'center' },
  photoNumberText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  emptyCard: { padding: 40, borderRadius: 16, borderWidth: 1, borderColor: '#333', alignItems: 'center' },
  emptyText: { color: '#666', fontSize: 14, marginTop: 12 },
  updateCard: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#333', marginBottom: 12 },
  updateHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  updateIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#96D7FE', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  updateInfo: { flex: 1 },
  updateTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  updateMeta: { color: '#666', fontSize: 12 },
  updateDescription: { color: '#ccc', fontSize: 14, lineHeight: 20 },
  updatePhotos: { marginTop: 12 },
  updatePhoto: { width: 120, height: 120, borderRadius: 8, marginRight: 8 },
  rewardStatsGrid: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  rewardStatCard: { flex: 1, padding: 20, borderRadius: 12, borderWidth: 1, borderColor: '#333', alignItems: 'center' },
  rewardStatValue: { color: '#4ade80', fontSize: 28, fontWeight: 'bold', marginBottom: 4 },
  rewardStatLabel: { color: '#666', fontSize: 12, textAlign: 'center' },
  iceCubeCard: { padding: 20, borderRadius: 16, borderWidth: 1, borderColor: '#96D7FE', marginBottom: 20, alignItems: 'center' },
  iceCubeTitle: { color: '#96D7FE', fontSize: 16, fontWeight: 'bold', marginBottom: 16 },
  iceCubeGrid: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  iceCubeContainer: { alignItems: 'center' },
  iceCubeWrapper: { position: 'relative', width: 60, height: 60 },
  iceCube: { width: 60, height: 60, borderRadius: 8, backgroundColor: '#1a1a1a', borderWidth: 2, borderColor: '#333', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  iceCubeFilled: { backgroundColor: '#96D7FE', borderColor: '#96D7FE' },
  iceCubeEmoji: { fontSize: 32, color: '#fff' },
  iceCubeValue: { color: '#96D7FE', fontSize: 12, fontWeight: 'bold' },
  cubeBlur: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  cubeLock: { fontSize: 20, color: '#fff' },
  iglooWrapper: { position: 'relative', width: 80, height: 80, marginBottom: 8 },
  igloo: { width: 80, height: 80, borderRadius: 12, backgroundColor: '#1a1a1a', borderWidth: 2, borderColor: '#333', justifyContent: 'center', alignItems: 'center' },
  iglooFilled: { backgroundColor: '#fbbf24', borderColor: '#fbbf24' },
  iglooBlur: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  iglooEmoji: { fontSize: 48 },
  iglooValue: { color: '#fbbf24', fontSize: 16, fontWeight: 'bold' },
  iceCubeProgress: { color: '#96D7FE', fontSize: 13, textAlign: 'center' },
  referralForm: { padding: 20, borderRadius: 16, borderWidth: 1, borderColor: '#333', marginBottom: 20 },
  referralFormHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  referralFormTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  referralFormSubtitle: { color: '#666', fontSize: 14, lineHeight: 20, marginBottom: 16 },
  inputGroup: { marginBottom: 16 },
  inputLabel: { color: '#96D7FE', fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: '#333', borderRadius: 8, padding: 12, color: '#fff', fontSize: 14 },
  textArea: { height: 80, textAlignVertical: 'top' },
  submitReferralButton: { backgroundColor: '#96D7FE', padding: 16, borderRadius: 12, alignItems: 'center', marginBottom: 16 },
  submitReferralButtonDisabled: { opacity: 0.6 },
  submitReferralText: { color: '#000', fontSize: 16, fontWeight: 'bold' },
  rewardStructure: { backgroundColor: '#0a0a0a', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#333' },
  rewardStructureTitle: { color: '#fbbf24', fontSize: 14, fontWeight: 'bold', marginBottom: 8 },
  rewardStructureText: { color: '#666', fontSize: 13, lineHeight: 20 },
  referralsList: { marginTop: 20 },
  referralsListHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  referralsBadge: { backgroundColor: '#96D7FE', width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  referralsBadgeText: { color: '#000', fontSize: 14, fontWeight: 'bold' },
  referralCard: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#333', marginBottom: 12 },
  referralCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  referralName: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  referralPhone: { color: '#666', fontSize: 13, marginBottom: 4 },
  referralDate: { color: '#666', fontSize: 11 },
  referralStatusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  referralStatusText: { color: '#000', fontSize: 12, fontWeight: 'bold' },
  referralReward: { backgroundColor: 'rgba(74, 222, 128, 0.1)', borderWidth: 1, borderColor: '#4ade80', padding: 12, borderRadius: 8, alignItems: 'center', marginBottom: 12 },
  referralRewardText: { color: '#4ade80', fontSize: 16, fontWeight: 'bold' },
  referralTimeline: { flexDirection: 'row', alignItems: 'center', paddingTop: 12, borderTopWidth: 1, borderTopColor: '#333' },
  timelineStep: { alignItems: 'center' },
  timelineStepActive: { opacity: 1 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#333', marginBottom: 4 },
  timelineLabel: { color: '#666', fontSize: 9 },
  timelineLine: { flex: 1, height: 2, backgroundColor: '#333', marginHorizontal: 4 },
  reviewCard: { padding: 20, borderRadius: 16, borderWidth: 1, borderColor: '#fbbf24', marginTop: 20 },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  reviewEmoji: { fontSize: 32 },
  reviewTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  reviewSubtitle: { color: '#999', fontSize: 14, lineHeight: 20, marginBottom: 20 },
  reviewButtons: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  reviewButton: { flex: 1, alignItems: 'center' },
  reviewButtonIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#96D7FE', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  reviewButtonEmoji: { fontSize: 24, fontWeight: 'bold', color: '#000' },
  reviewButtonText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  reviewFooter: { color: '#96D7FE', fontSize: 13, textAlign: 'center' },

  bottomTabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: Platform.OS === 'ios' ? 88 : 68,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 50,
    elevation: 12,
  },
  bottomTabInner: {
    flexDirection: 'row',
    backgroundColor: 'transparent',
    width: '100%',
    paddingHorizontal: 8,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 20 : 10,
    borderTopWidth: 1,
    borderTopColor: '#333',
    justifyContent: 'space-between',
  },
  bottomTab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bottomTabIcon: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', marginBottom: 4, position: 'relative' },
  bottomTabIconActive: { backgroundColor: '#96D7FE' },
  bottomTabLabel: { color: '#666', fontSize: 10, fontWeight: '600' },
  bottomTabLabelActive: { color: '#96D7FE' },
  bottomTabBadge: { position: 'absolute', top: -2, right: -2, backgroundColor: '#ef4444', minWidth: 18, height: 18, borderRadius: 9, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: '#000' },
  bottomTabBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
    stagesProgressCard: {
      padding: 20,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: '#333',
      marginBottom: 20,
    },
    stagesProgressHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    stagesProgressLabel: {
      color: '#96D7FE',
      fontSize: 16,
      fontWeight: 'bold',
    },
    stagesProgressPercent: {
      color: '#96D7FE',
      fontSize: 32,
      fontWeight: 'bold',
    },
    stagesProgressSubtext: {
      color: '#666',
      fontSize: 13,
      marginTop: 8,
      textAlign: 'center',
    },
});

export default HomeownerDashboard;
