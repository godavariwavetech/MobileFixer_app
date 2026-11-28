import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StockSearchScreen } from '../src/screens/StockSearchScreen';
import { Button } from '../src/components/Button';
import { Chips } from '../src/components/ui';
import { getMobileOptions, getStock, searchStock } from '../src/api';

jest.mock('../src/api', () => ({
  getStock: jest.fn(),
  getMobileOptions: jest.fn(),
  searchStock: jest.fn(),
}));

const mockStock = {
  summary: { totalCount: 2, totalAmount: 45000, inStock: 2, sold: 0 },
  items: [
    {
      id: '1',
      brand: 'Apple',
      model: 'Apple iPhone 13',
      modelNumber: 'iPhone 13',
      memory: '128 GB',
      ram: '4 GB',
      color: 'Midnight',
      serial: 'AP123',
      imei: '86XXXXXXXXX1234',
      customerPhone: '9876543210',
      status: 'in_stock' as const,
      inCatalog: false,
      imageUrl: null,
      price: 35000,
    },
    {
      id: '2',
      brand: 'Samsung',
      model: 'Samsung Galaxy S21',
      modelNumber: 'Galaxy S21',
      memory: '256 GB',
      ram: '8 GB',
      color: 'Phantom Gray',
      serial: 'SM456',
      imei: '86XXXXXXXXX5678',
      customerPhone: '9123456789',
      status: 'in_stock' as const,
      inCatalog: false,
      imageUrl: null,
      price: 25000,
    },
  ],
};

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 400, height: 800 },
  insets: { top: 0, bottom: 0, left: 0, right: 0 },
};

describe('StockSearchScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getStock as jest.Mock).mockResolvedValue(mockStock);
    (getMobileOptions as jest.Mock).mockResolvedValue({ products: ['Mobile', 'Tablet'], brands: [], staff: [], memories: [], colors: [], finance: [] });
    (searchStock as jest.Mock).mockResolvedValue([
      { item: mockStock.items[0], matchedOn: { field: 'model', value: 'iPhone 13' } },
    ]);
  });

  test('searches by model and calls searchStock with model mode', async () => {
    const navigation = { goBack: jest.fn(), popTo: jest.fn(), navigate: jest.fn() } as any;
    let screen!: TestRenderer.ReactTestRenderer;

    await act(async () => {
      screen = TestRenderer.create(
        <SafeAreaProvider initialMetrics={SAFE_METRICS}>
          <NavigationContainer>
            <StockSearchScreen navigation={navigation} route={{ key: 'stock', name: 'StockSearch' }} />
          </NavigationContainer>
        </SafeAreaProvider>,
      );
    });

    const root = screen.root;

    // Switch to Model search mode using Chips onChange
    const chips = root.findAllByType(Chips)[1]; // [0] = In Stock / Sold tabs, [1] = Search By
    expect(chips).toBeTruthy();

    await act(async () => {
      chips.props.onChange('model');
    });

    // Type model name in input
    const input = root.findByType(TextInput);
    await act(async () => {
      input.props.onChangeText('iPhone 13');
    });

    // Press Search button
    const searchBtn = root.findAllByType(Button).find(b => b.props.title === 'Search');
    expect(searchBtn).toBeTruthy();

    await act(async () => {
      searchBtn!.props.onPress();
    });

    expect(searchStock).toHaveBeenCalledWith('iPhone 13', 'model');

    await act(async () => {
      screen.unmount();
    });
  });

  test('searches with All mode by default supporting model and mobile number', async () => {
    const navigation = { goBack: jest.fn(), popTo: jest.fn(), navigate: jest.fn() } as any;
    let screen!: TestRenderer.ReactTestRenderer;

    await act(async () => {
      screen = TestRenderer.create(
        <SafeAreaProvider initialMetrics={SAFE_METRICS}>
          <NavigationContainer>
            <StockSearchScreen navigation={navigation} route={{ key: 'stock', name: 'StockSearch' }} />
          </NavigationContainer>
        </SafeAreaProvider>,
      );
    });

    const root = screen.root;
    const input = root.findByType(TextInput);

    await act(async () => {
      input.props.onChangeText('iPhone');
    });

    const searchBtn = root.findAllByType(Button).find(b => b.props.title === 'Search');
    await act(async () => {
      searchBtn!.props.onPress();
    });

    expect(searchStock).toHaveBeenCalledWith('iPhone', 'all');

    await act(async () => {
      screen.unmount();
    });
  });
});
