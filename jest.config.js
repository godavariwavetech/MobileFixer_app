module.exports = {
  preset: '@react-native/jest-preset',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-screens|react-native-safe-area-context|react-native-svg)/)',
  ],
  moduleNameMapper: {
    '\\.svg$': '<rootDir>/__mocks__/svg.js',
    '^@react-native-community/datetimepicker$': '<rootDir>/__mocks__/native.js',
    '^@react-native-documents/picker$': '<rootDir>/__mocks__/native.js',
    '^@react-native-async-storage/async-storage$': '<rootDir>/__mocks__/storage.js',
  },
};
