// Jest stand-ins for native-only modules (date picker, document picker).
module.exports = {
  __esModule: true,
  default: () => null,
  pick: async () => [],
  types: { images: 'image/*', pdf: 'application/pdf', zip: 'application/zip' },
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
  isErrorWithCode: () => false,
};
