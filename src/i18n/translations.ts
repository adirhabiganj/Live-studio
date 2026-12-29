import type { Language, NavSection } from '../types/studio';

export const TRANSLATIONS: Record<
  Language,
  {
    appName: string;
    nav: Record<NavSection, string>;
    studio: {
      preview: string;
      program: string;
      live: string;
      standby: string;
      take: string;
      quickTake: string;
      scenes: string;
      sources: string;
      properties: string;
      audioMixer: string;
      multiview: string;
      studioView: string;
      popoutProgram: string;
      fullscreen: string;
      cut: string;
      fade: string;
      dissolve: string;
      stinger: string;
      duration: string;
      startStreaming: string;
      stopStreaming: string;
      startRecording: string;
      stopRecording: string;
      pauseRecording: string;
      resumeRecording: string;
      master: string;
      onAir: string;
      offAir: string;
      monitor: string;
      noSourceSelected: string;
      addSource: string;
      addScene: string;
    };
    remote: {
      title: string;
      generateConnection: string;
      qrPairing: string;
      inviteLink: string;
      pairingCode: string;
      expiry: string;
      pendingRequests: string;
      connectedDevices: string;
      approve: string;
      reject: string;
      revoke: string;
      remoteControl: string;
      intercom: string;
      openMobileCam: string;
      openGuestPortal: string;
    };
    common: {
      connected: string;
      connecting: string;
      disconnected: string;
      save: string;
      cancel: string;
      delete: string;
      rename: string;
      duplicate: string;
      copy: string;
      copied: string;
      english: string;
      bengali: string;
      newProject: string;
      saveProject: string;
      exportProject: string;
      importProject: string;
    };
  }
> = {
  en: {
    appName: 'Windows Live Studio',
    nav: {
      dashboard: 'Dashboard',
      studio: 'Studio',
      scenes: 'Scenes',
      sources: 'Sources',
      'remote-devices': 'Remote Devices',
      audio: 'Audio',
      graphics: 'Graphics',
      broadcast: 'Broadcast',
      recordings: 'Recordings',
      history: 'History',
      settings: 'Settings',
    },
    studio: {
      preview: 'Preview',
      program: 'Program',
      live: 'LIVE',
      standby: 'STANDBY',
      take: 'Take',
      quickTake: 'Quick Take',
      scenes: 'Scenes',
      sources: 'Sources',
      properties: 'Source Properties',
      audioMixer: 'Audio Mixer',
      multiview: 'Multiview',
      studioView: 'Studio View',
      popoutProgram: 'Pop-out Monitor',
      fullscreen: 'Fullscreen',
      cut: 'Cut',
      fade: 'Fade',
      dissolve: 'Dissolve',
      stinger: 'Stinger',
      duration: 'Duration',
      startStreaming: 'Start Streaming',
      stopStreaming: 'Stop Streaming',
      startRecording: 'Start Recording',
      stopRecording: 'Stop Recording',
      pauseRecording: 'Pause',
      resumeRecording: 'Resume',
      master: 'Master',
      onAir: 'Broadcast',
      offAir: 'Off-Air',
      monitor: 'Monitor',
      noSourceSelected: 'Select a source or scene layer to inspect its properties.',
      addSource: 'Add Source',
      addScene: 'New Scene',
    },
    remote: {
      title: 'Remote Android Cameras & Guests',
      generateConnection: 'Generate Connection',
      qrPairing: 'QR Code Pairing',
      inviteLink: 'Invitation Link',
      pairingCode: 'Pairing Code',
      expiry: 'Expires in',
      pendingRequests: 'Pending Authorization Requests',
      connectedDevices: 'Authorized Devices',
      approve: 'Approve',
      reject: 'Reject',
      revoke: 'Revoke Access',
      remoteControl: 'Remote Camera Control',
      intercom: 'Private Intercom',
      openMobileCam: 'Open Android Camera App',
      openGuestPortal: 'Open Guest Interview Link',
    },
    common: {
      connected: 'Connected',
      connecting: 'Connecting',
      disconnected: 'Disconnected',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      rename: 'Rename',
      duplicate: 'Duplicate',
      copy: 'Copy',
      copied: 'Copied',
      english: 'English',
      bengali: 'বাংলা',
      newProject: 'New Project',
      saveProject: 'Save Project',
      exportProject: 'Export JSON',
      importProject: 'Import JSON',
    },
  },
  bn: {
    appName: 'উইন্ডোজ লাইভ স্টুডিও',
    nav: {
      dashboard: 'ড্যাশবোর্ড',
      studio: 'স্টুডিও',
      scenes: 'সিন',
      sources: 'সোর্স',
      'remote-devices': 'রিমোট ডিভাইস',
      audio: 'অডিও মিক্সার',
      graphics: 'গ্রাফিক্স',
      broadcast: 'ব্রডকাস্ট',
      recordings: 'রেকর্ডিং',
      history: 'ইতিহাস',
      settings: 'সেটিংস',
    },
    studio: {
      preview: 'প্রিভিউ',
      program: 'প্রোগ্রাম',
      live: 'লাইভ',
      standby: 'স্ট্যান্ডবাই',
      take: 'টেক',
      quickTake: 'কুইক টেক',
      scenes: 'সিনসমূহ',
      sources: 'সোর্সসমূহ',
      properties: 'সোর্স প্রপার্টিজ',
      audioMixer: 'অডিও মিক্সার',
      multiview: 'মাল্টিভিউ',
      studioView: 'স্টুডিও ভিউ',
      popoutProgram: 'আলাদা মনিটর',
      fullscreen: 'পূর্ণ স্ক্রিন',
      cut: 'কাট',
      fade: 'ফেড',
      dissolve: 'ডিজল্ভ',
      stinger: 'স্টিঙ্গার',
      duration: 'সময়কাল',
      startStreaming: 'লাইভ শুরু করুন',
      stopStreaming: 'লাইভ বন্ধ করুন',
      startRecording: 'রেকর্ডিং শুরু',
      stopRecording: 'রেকর্ডিং বন্ধ',
      pauseRecording: 'বিরতি',
      resumeRecording: 'পুনরায় শুরু',
      master: 'মাস্টার',
      onAir: 'সম্প্রচারে',
      offAir: 'অফ-এয়ার',
      monitor: 'মনিটর',
      noSourceSelected: 'প্রপার্টিজ দেখার জন্য একটি সোর্স বা লেয়ার নির্বাচন করুন।',
      addSource: 'সোর্স যোগ করুন',
      addScene: 'নতুন সিন',
    },
    remote: {
      title: 'রিমোট অ্যান্ড্রয়েড ক্যামেরা ও গেস্ট',
      generateConnection: 'কানেকশন তৈরি করুন',
      qrPairing: 'কিউআর কোড পেয়ারিং',
      inviteLink: 'আমন্ত্রণ লিংক',
      pairingCode: 'পেয়ারিং কোড',
      expiry: 'মেয়াদ',
      pendingRequests: 'অনুমোদনের অপেক্ষায় অনুরোধসমূহ',
      connectedDevices: 'অনুমোদিত ডিভাইসসমূহ',
      approve: 'অনুমোদন',
      reject: 'প্রত্যাখ্যান',
      revoke: 'অ্যাক্সেস বাতিল',
      remoteControl: 'রিমোট ক্যামেরা নিয়ন্ত্রণ',
      intercom: 'ব্যক্তিগত ইন্টারকম',
      openMobileCam: 'অ্যান্ড্রয়েড ক্যামেরা অ্যাপ খুলুন',
      openGuestPortal: 'গেস্ট ইন্টারভিউ লিংক খুলুন',
    },
    common: {
      connected: 'সংযুক্ত',
      connecting: 'সংযোগ হচ্ছে',
      disconnected: 'বিচ্ছিন্ন',
      save: 'সংরক্ষণ',
      cancel: 'বাতিল',
      delete: 'মুছুন',
      rename: 'নাম পরিবর্তন',
      duplicate: 'অনুলিপি',
      copy: 'কপি',
      copied: 'কপি হয়েছে',
      english: 'English',
      bengali: 'বাংলা',
      newProject: 'নতুন প্রজেক্ট',
      saveProject: 'প্রজেক্ট সংরক্ষণ',
      exportProject: 'এক্সপোর্ট',
      importProject: 'ইমপোর্ট',
    },
  },
};
