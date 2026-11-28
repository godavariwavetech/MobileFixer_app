import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert, Image, Modal } from 'react-native';
import { DocRow } from '../src/components/form';

jest.spyOn(Alert, 'alert');

describe('DocRow component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders upload button when no file is uploaded', async () => {
    const onChange = jest.fn();
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<DocRow label="Buyer Photo" onChange={onChange} />);
    });
    const root = tree.root;

    expect(root.findByProps({ accessibilityLabel: 'Upload Buyer Photo' })).toBeTruthy();
    await act(async () => {
      tree.unmount();
    });
  });

  test('shows open image box without eye icon, and asks for confirmation on delete', async () => {
    const onChange = jest.fn();
    const file = { name: 'buyer.jpg', uri: 'file:///data/buyer.jpg', type: 'image/jpeg' };
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<DocRow label="Buyer Photo" file={file} onChange={onChange} />);
    });
    const root = tree.root;

    // Open image box exists with image preview
    const openBox = root.findByProps({ accessibilityLabel: 'View Buyer Photo full size' });
    expect(openBox).toBeTruthy();

    const img = openBox.findByType(Image);
    expect(img.props.source).toEqual({ uri: 'file:///data/buyer.jpg' });

    // Eye button for viewing is not present
    expect(root.findAllByProps({ accessibilityLabel: 'View Buyer Photo' })).toHaveLength(0);

    // Clicking delete prompts Alert.alert
    const deleteBtn = root.findByProps({ accessibilityLabel: 'Remove Buyer Photo' });
    await act(async () => {
      deleteBtn.props.onPress();
    });

    expect(Alert.alert).toHaveBeenCalledWith(
      'Delete Attachment',
      'Are you sure you want to delete the Buyer Photo attachment?',
      expect.any(Array),
      { cancelable: true },
    );

    // Trigger Delete option in Alert
    const alertButtons = (Alert.alert as jest.Mock).mock.calls[0][2];
    const deleteOption = alertButtons.find((b: any) => b.text === 'Delete');
    expect(deleteOption).toBeTruthy();

    await act(async () => {
      deleteOption.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(undefined);

    await act(async () => {
      tree.unmount();
    });
  });

  test('tapping open image box opens full screen modal', async () => {
    const onChange = jest.fn();
    const file = { name: 'buyer.jpg', uri: 'file:///data/buyer.jpg', type: 'image/jpeg' };
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<DocRow label="Buyer Photo" file={file} onChange={onChange} />);
    });
    const root = tree.root;

    const modal = root.findByType(Modal);
    expect(modal.props.visible).toBe(false);

    const openBox = root.findByProps({ accessibilityLabel: 'View Buyer Photo full size' });
    await act(async () => {
      openBox.props.onPress();
    });

    expect(modal.props.visible).toBe(true);

    await act(async () => {
      tree.unmount();
    });
  });
});
