module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    // allow `const { id: _id, ...rest } = obj` to drop fields
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
  },
};
