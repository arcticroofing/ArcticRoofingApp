import React, { useEffect, useRef } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { Home, Shield, ChevronRight, Snowflake } from 'lucide-react-native';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Animated,
  Dimensions,
  StatusBar,
  Image,
  Platform, // ADD THIS
} from 'react-native';

const { width, height } = Dimensions.get('window');

export default function WelcomeScreen({ navigation }: any) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
    ]).start();

    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 20000,
        useNativeDriver: true,
      })
    ).start();
  }, []);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <LinearGradient
        colors={['#000814', '#001d3d', '#000814']}
        style={styles.gradient}
      >
        <Animated.View style={[styles.snowflake1, { transform: [{ rotate: spin }] }]}>
          <Snowflake size={60} color="rgba(150, 215, 254, 0.1)" strokeWidth={1} />
        </Animated.View>
        <Animated.View style={[styles.snowflake2, { transform: [{ rotate: spin }] }]}>
          <Snowflake size={80} color="rgba(150, 215, 254, 0.08)" strokeWidth={1} />
        </Animated.View>
        <Animated.View style={[styles.snowflake3, { transform: [{ rotate: spin }] }]}>
          <Snowflake size={100} color="rgba(150, 215, 254, 0.06)" strokeWidth={1} />
        </Animated.View>

        <SafeAreaView style={styles.safeArea}>
          <View style={styles.content}>
            {/* Logo Section */}
            <Animated.View
              style={[
                styles.logoSection,
                {
                  opacity: fadeAnim,
                  transform: [{ scale: scaleAnim }],
                },
              ]}
            >
              <View style={styles.logoContainer}>
                <LinearGradient
                  colors={['#96D7FE', '#7bc5ec', '#5ab3da']}
                  style={styles.logoCircle}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <View style={styles.logoInner}>
                    <Image
                      source={require('../../assets/logo.png')}
                      style={styles.logoImage}
                      resizeMode="contain"
                    />
                  </View>
                </LinearGradient>
                <View style={styles.logoGlow} />
              </View>
              <Text style={styles.title}>ArcticPortal</Text>
              <View style={styles.divider} />
              <Text style={styles.subtitle}>Arctic Roofing & Restoration</Text>
              <Text style={styles.tagline}>You are in ArcticHands</Text>
            </Animated.View>

            {/* Buttons Section */}
            <Animated.View
              style={[
                styles.buttonsSection,
                {
                  opacity: fadeAnim,
                  transform: [{ translateY: slideAnim }],
                },
              ]}
            >
              {/* Homeowner Button */}
              <TouchableOpacity
                style={styles.buttonWrapper}
                onPress={() => navigation.navigate('HomeownerLogin')}
                activeOpacity={0.9}
              >
                <LinearGradient
                  colors={['#96D7FE', '#7bc5ec']}
                  style={styles.homeownerButton}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <View style={styles.buttonIconContainer}>
                    <View style={styles.buttonIconCircle}>
                      <Home size={28} color="#000814" strokeWidth={2.5} />
                    </View>
                  </View>
                  <View style={styles.buttonTextContainer}>
                    <Text style={styles.buttonTitle}>Homeowner Portal</Text>
                    <Text style={styles.buttonSubtitle}>Track your roofing project</Text>
                  </View>
                  <ChevronRight size={24} color="#000814" strokeWidth={3} />
                </LinearGradient>
                <View style={styles.buttonShadow} />
              </TouchableOpacity>

              {/* Manager Button */}
              <TouchableOpacity
                style={styles.buttonWrapper}
                onPress={() => navigation.navigate('ManagerLogin')}
                activeOpacity={0.9}
              >
                <BlurView intensity={20} tint="dark" style={styles.managerButton}>
                  <View style={styles.managerButtonInner}>
                    <View style={styles.buttonIconContainer}>
                      <View style={styles.managerIconCircle}>
                        <Shield size={28} color="#96D7FE" strokeWidth={2.5} />
                      </View>
                    </View>
                    <View style={styles.buttonTextContainer}>
                      <Text style={styles.managerButtonTitle}>Manager Portal</Text>
                      <Text style={styles.managerButtonSubtitle}>Manage all projects</Text>
                    </View>
                    <ChevronRight size={24} color="#96D7FE" strokeWidth={3} />
                  </View>
                </BlurView>
              </TouchableOpacity>
            </Animated.View>

            {/* Footer */}
            <Animated.View
              style={[
                styles.footer,
                {
                  opacity: fadeAnim,
                },
              ]}
            >
              <View style={styles.footerDivider} />
              <Text style={styles.footerText}>New Jersey's Premier Roofing Company</Text>
              <Text style={styles.footerSubtext}>Serving New Jersey & East Pennsylvania</Text>
              <View style={styles.footerBadges}>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>⭐ 5.0 Rating</Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>🏆 Licensed & Insured</Text>
                </View>
              </View>
            </Animated.View>
          </View>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
}
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000814',
  },
  gradient: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  snowflake1: {
    position: 'absolute',
    top: '15%',
    right: 30,
    opacity: 0.3,
  },
  snowflake2: {
    position: 'absolute',
    top: '40%',
    left: 20,
    opacity: 0.3,
  },
  snowflake3: {
    position: 'absolute',
    bottom: '25%',
    right: 50,
    opacity: 0.3,
  },
  content: {
    flex: 1,
    justifyContent: 'space-evenly', // Changed from space-between
    padding: 24,
    paddingTop: Platform.OS === 'ios' ? 60 : 40, // Add extra padding for iOS notch
    paddingBottom: Platform.OS === 'ios' ? 40 : 40,
  },
  logoSection: {
    alignItems: 'center',
    marginTop: 20, // Reduced from height * 0.08
  },
  logoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  logoCircle: {
    width: 120, // Reduced from 140
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#96D7FE',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.8,
    shadowRadius: 30,
    elevation: 20,
  },
  logoInner: {
    width: 110, // Reduced from 128
    height: 110,
    borderRadius: 55,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  logoImage: {
    width: 85, // Reduced from 100
    height: 85,
  },
  logoGlow: {
    position: 'absolute',
    width: 160, // Reduced from 180
    height: 160,
    borderRadius: 80,
    backgroundColor: '#96D7FE',
    opacity: 0.15,
    zIndex: -1,
  },
  title: {
    fontSize: 36, // Reduced from 42
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 12,
    textAlign: 'center',
    letterSpacing: 1,
    textShadowColor: 'rgba(150, 215, 254, 0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  divider: {
    width: 60,
    height: 3,
    backgroundColor: '#96D7FE',
    borderRadius: 2,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 14, // Reduced from 16
    color: '#96D7FE',
    textAlign: 'center',
    fontWeight: '600',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  tagline: {
    fontSize: 16, // Reduced from 18
    color: '#96D7FE',
    textAlign: 'center',
    marginTop: 12,
    fontWeight: '500',
    letterSpacing: 0.5,
  },
  buttonsSection: {
    gap: 16, // Reduced from 20
    marginVertical: 10, // Reduced from 20
  },
  buttonWrapper: {
    position: 'relative',
  },
  homeownerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18, // Reduced from 20
    borderRadius: 20,
    shadowColor: '#96D7FE',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 15,
  },
  buttonShadow: {
    position: 'absolute',
    top: 4,
    left: 4,
    right: 4,
    bottom: 4,
    backgroundColor: '#96D7FE',
    borderRadius: 20,
    opacity: 0.3,
    zIndex: -1,
  },
  managerButton: {
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(150, 215, 254, 0.5)',
  },
  managerButtonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18, // Reduced from 20
    backgroundColor: 'rgba(150, 215, 254, 0.05)',
  },
  buttonIconContainer: {
    marginRight: 16,
  },
  buttonIconCircle: {
    width: 52, // Reduced from 56
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(0, 8, 20, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  managerIconCircle: {
    width: 52, // Reduced from 56
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(150, 215, 254, 0.1)',
    borderWidth: 2,
    borderColor: 'rgba(150, 215, 254, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonTextContainer: {
    flex: 1,
  },
  buttonTitle: {
    fontSize: 17, // Reduced from 18
    fontWeight: 'bold',
    color: '#000814',
    marginBottom: 4,
  },
  buttonSubtitle: {
    fontSize: 13, // Reduced from 14
    color: 'rgba(0, 8, 20, 0.7)',
    fontWeight: '500',
  },
  managerButtonTitle: {
    fontSize: 17, // Reduced from 18
    fontWeight: 'bold',
    color: '#96D7FE',
    marginBottom: 4,
  },
  managerButtonSubtitle: {
    fontSize: 13, // Reduced from 14
    color: 'rgba(150, 215, 254, 0.7)',
    fontWeight: '500',
  },
  footer: {
    alignItems: 'center',
    marginTop: 10, // Reduced from 20
  },
  footerDivider: {
    width: 40,
    height: 2,
    backgroundColor: 'rgba(150, 215, 254, 0.3)',
    marginBottom: 12, // Reduced from 16
  },
  footerText: {
    fontSize: 13, // Reduced from 14
    color: '#96D7FE',
    fontWeight: '600',
    marginBottom: 4,
    textAlign: 'center',
  },
  footerSubtext: {
    fontSize: 11, // Reduced from 12
    color: 'rgba(150, 215, 254, 0.6)',
    marginBottom: 12, // Reduced from 16
    textAlign: 'center',
  },
  footerBadges: {
    flexDirection: 'row',
    gap: 12,
  },
  badge: {
    backgroundColor: 'rgba(150, 215, 254, 0.1)',
    paddingHorizontal: 10, // Reduced from 12
    paddingVertical: 5, // Reduced from 6
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(150, 215, 254, 0.2)',
  },
  badgeText: {
    fontSize: 10, // Reduced from 11
    color: '#96D7FE',
    fontWeight: '600',
  },
});
