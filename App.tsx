import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Modal, StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createNavigationContainerRef, NavigationContainer, NavigatorScreenParams } from '@react-navigation/native';
import { loadToken, setOnLoggedOut } from './src/http';
import { resetPush, syncPush } from './src/push';
import { getMe, LoginMode, logout, ME, setOnUserChanged, User } from './src/api';
import { hasPin } from './src/lock';
import { mustUpdate, UpdateRequired } from './src/update';
import { startRoute } from './src/home';
import { LockScreen, SetupLockScreen } from './src/screens/LockScreens';
import { SignupScreen } from './src/screens/SignupScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { CatalogScreen } from './src/screens/CatalogScreen';
import { CatalogItemScreen } from './src/screens/CatalogItemScreen';
import { MWalletScreen } from './src/screens/MWalletScreen';
import { ManualInvoiceScreen, PurchasesScreen, QuickBillScreen } from './src/screens/bill/ManualScreens';
import { NoteEditScreen, NotesScreen } from './src/screens/NotesScreens';
import { CustomersScreen } from './src/screens/CustomersScreen';
import type { Note } from './src/api';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { VerifyScreen } from './src/screens/VerifyScreen';
import { BusinessModulesScreen } from './src/screens/BusinessModulesScreen';
import { SalesDetailsScreen } from './src/screens/SalesDetailsScreen';
import { ReportsScreen } from './src/screens/ReportsScreen';
import { PendingAmountScreen } from './src/screens/PendingAmountScreen';
import { SalesDashboardScreen } from './src/screens/SalesDashboardScreen';
import { AddMobileScreen } from './src/screens/AddMobileScreen';
import { SellSearchScreen } from './src/screens/SellSearchScreen';
import { MobileDetailsScreen } from './src/screens/MobileDetailsScreen';
import { StockSearchScreen } from './src/screens/StockSearchScreen';
import { UniversalSearchScreen } from './src/screens/UniversalSearchScreen';
import { NewJobSheetScreen } from './src/screens/NewJobSheetScreen';
import { ImeiCheckScreen } from './src/screens/ImeiCheckScreen';
import { ChatListScreen, ChatRoomInfoScreen, ChatRoomScreen } from './src/screens/ChatScreens';
import { AddTechnicianScreen, AssignJobScreen, TechnicianDetailsScreen, TechniciansScreen, UpdateJobStatusScreen } from './src/screens/TechnicianScreens';
import { BuyMultipleScreen } from './src/screens/BuyMultipleScreen';
import { EnquiriesScreen, EnquiryDetailsScreen, NewEnquiryScreen } from './src/screens/EnquiryScreens';
import { AddItemsScreen, BillDashboardScreen, CreateInvoiceScreen, InvoicePaymentScreen, InvoiceSummaryScreen, NewItemScreen, NewPartyScreen, SelectPartyScreen } from './src/screens/bill/InvoiceScreens';
import { InvoicePreviewScreen } from './src/screens/bill/PreviewScreen';
import { DthRechargeScreen, MobileRechargeScreen, RechargeDraft, RechargeHistoryScreen, RechargeHomeScreen, RechargePlansScreen, RechargeReviewScreen, RechargeStatusScreen } from './src/screens/RechargeScreens';
import type { RechargePlan } from './src/api';
import { PaymentInListScreen, PaymentSuccessScreen, RecordPaymentScreen } from './src/screens/bill/PaymentScreens';
import { MainTabs, Tabs } from './src/MainTabs';
import { RepairsScreen } from './src/screens/RepairsScreen';
import { JobSheetDetailsScreen } from './src/screens/JobSheetDetailsScreen';
import { TechnicianHomeScreen, TechnicianProfileScreen } from './src/screens/TechnicianHomeScreen';
import { DcClaimNewScreen, DcClaimsScreen, DcDevicesScreen, DcHomeScreen, DcPlansScreen, DcRegisterScreen } from './src/screens/DamageCareScreens';

export type RootStack = {
  Onboarding: undefined;
  Login: undefined;
  Verify: { phone: string; resendAfterSec: number; mode?: LoginMode };
  Signup: undefined;
  SetupLock: { fromProfile?: boolean } | undefined;
  Main: NavigatorScreenParams<Tabs> | undefined;
  Repairs: undefined;
  BusinessModules: undefined;
  SalesDetails: undefined;
  Reports: undefined;
  PendingAmount: undefined;
  SalesDashboard: undefined;
  AddMobile: undefined;
  SellSearch: undefined;
  MobileDetails: { id: string };
  StockSearch: undefined;
  UniversalSearch: undefined;
  NewJobSheet: { phone?: string; model?: string; problem?: string; price?: number; enquiryId?: string } | undefined;
  ImeiCheck: undefined;
  ChatList: undefined;
  ChatRoom: { id: string };
  ChatRoomInfo: { id: string };
  Technicians: undefined;
  TechnicianDetails: { id: string };
  AssignJob: { jobId: string; technicianId?: string };
  UpdateJobStatus: { jobId: string };
  JobSheetDetails: { jobId: string };
  AddTechnician: undefined;
  BuyMultiple: undefined;
  Enquiries: undefined;
  EnquiryDetails: { id: string };
  NewEnquiry: { id?: string } | undefined; // id = edit that enquiry
  BillDashboard: { tab?: 'all' | 'sales' | 'purchase' | 'quick' } | undefined;
  CreateInvoice: undefined;
  SelectParty: undefined;
  NewParty: undefined;
  AddItems: undefined;
  NewItem: undefined;
  InvoiceSummary: undefined;
  InvoicePayment: undefined;
  InvoicePreview: { invoiceId?: string };
  PaymentInList: undefined;
  RecordPayment: { invoiceId?: string };
  PaymentSuccess: { paymentId: string };
  RechargeHome: undefined;
  MobileRecharge: { number?: string; operator?: string; circle?: string; plan?: RechargePlan };
  RechargePlans: { number: string; operator: string; circle: string; selectedId?: string };
  DthRecharge: { number?: string; operator?: string };
  RechargeReview: { input: RechargeDraft };
  RechargeStatus: { id: string; details?: boolean };
  RechargeHistory: undefined;
  Profile: undefined;
  Catalog: undefined;
  CatalogItem: { id: string };
  MWallet: { wallet?: 'rc'; amount?: number } | undefined; // amount: prefilled top-up (Damage Care short wallet)
  ManualInvoice: undefined;
  QuickBill: undefined;
  Purchases: undefined;
  Notes: undefined;
  Customers: undefined;
  NoteEdit: { note?: Note };
  DcHome: undefined;
  DcPlans: undefined;
  DcRegister: { purchaseId?: string } | undefined;
  DcDevices: { status?: string; id?: string } | undefined;
  DcClaims: undefined;
  DcClaimNew: undefined;
};

const Stack = createNativeStackNavigator<RootStack>();
const RELOCK_MS = 5 * 60 * 1000; // back from the background after this long = PIN / fingerprint again
const nav = createNavigationContainerRef<RootStack>();

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [start, setStart] = useState<keyof RootStack>();
  const [locked, setLocked] = useState(false); // app PIN / fingerprint screen over everything
  const [outdated, setOutdated] = useState(false); // force update, checked on start and when the app comes back
  useEffect(() => {
    mustUpdate().then(setOutdated);
    setOnUserChanged(setUser);
    setOnLoggedOut(() => {
      void logout();
      if (nav.isReady()) nav.reset({ index: 0, routes: [{ name: 'Login' }] });
    });
    loadToken()
      .then(async t => {
        if (!t) return setStart('Onboarding');
        const u = await getMe();
        setLocked(await hasPin());
        setStart(await startRoute(u));
      })
      .catch(() => setStart('Onboarding'));
    return () => { setOnUserChanged(() => {}); setOnLoggedOut(() => {}); };
  }, []);
  // Chat push: listen to the groups after login, stop on logout.
  const pushed = useRef(false);
  useEffect(() => {
    if (user?.role === 'owner') { pushed.current = true; void syncPush(); }
    else if (!user && pushed.current) { pushed.current = false; void resetPush(); }
  }, [user?.id, user?.role, user?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let away = 0;
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') mustUpdate().then(setOutdated);
      if (st === 'background') away = Date.now();
      else if (st === 'active' && away && Date.now() - away > RELOCK_MS) {
        away = 0;
        hasPin().then(p => p && !!ME && setLocked(true));
      }
    });
    return () => sub.remove();
  }, []);
  if (!start) return null;
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <NavigationContainer ref={nav}>
        <Stack.Navigator initialRouteName={start} screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Verify" component={VerifyScreen} />
          <Stack.Screen name="Signup" component={SignupScreen} />
          <Stack.Screen name="SetupLock" component={SetupLockScreen} />
          <Stack.Screen name="Main">
            {props => user?.role === 'technician' ? <TechnicianHomeScreen {...props} /> : user?.role === 'owner' ? <MainTabs {...props} /> : <View><ActivityIndicator /></View>}
          </Stack.Screen>
          <Stack.Screen name="ChatList" component={ChatListScreen} />
          <Stack.Screen name="ChatRoom" component={ChatRoomScreen} />
          <Stack.Screen name="ChatRoomInfo" component={ChatRoomInfoScreen} />
          <Stack.Screen name="UpdateJobStatus" component={UpdateJobStatusScreen} />
          <Stack.Screen name="JobSheetDetails" component={JobSheetDetailsScreen} />
          <Stack.Screen name="Profile" component={user?.role === 'technician' ? TechnicianProfileScreen : ProfileScreen} />
          {user?.role === 'owner' && <Stack.Group>
          <Stack.Screen name="Repairs" component={RepairsScreen} />
          <Stack.Screen name="DcHome" component={DcHomeScreen} />
          <Stack.Screen name="DcPlans" component={DcPlansScreen} />
          <Stack.Screen name="DcRegister" component={DcRegisterScreen} />
          <Stack.Screen name="DcDevices" component={DcDevicesScreen} />
          <Stack.Screen name="DcClaims" component={DcClaimsScreen} />
          <Stack.Screen name="DcClaimNew" component={DcClaimNewScreen} />
          <Stack.Screen name="BusinessModules" component={BusinessModulesScreen} />
          <Stack.Screen name="SalesDetails" component={SalesDetailsScreen} />
          <Stack.Screen name="Reports" component={ReportsScreen} />
          <Stack.Screen name="PendingAmount" component={PendingAmountScreen} />
          <Stack.Screen name="SalesDashboard" component={SalesDashboardScreen} />
          <Stack.Screen name="AddMobile" component={AddMobileScreen} />
          <Stack.Screen name="SellSearch" component={SellSearchScreen} />
          <Stack.Screen name="MobileDetails" component={MobileDetailsScreen} />
          <Stack.Screen name="StockSearch" component={StockSearchScreen} />
          <Stack.Screen name="UniversalSearch" component={UniversalSearchScreen} />
          <Stack.Screen name="NewJobSheet" component={NewJobSheetScreen} />
          <Stack.Screen name="ImeiCheck" component={ImeiCheckScreen} />
          <Stack.Screen name="Technicians" component={TechniciansScreen} />
          <Stack.Screen name="TechnicianDetails" component={TechnicianDetailsScreen} />
          <Stack.Screen name="AssignJob" component={AssignJobScreen} />
          <Stack.Screen name="AddTechnician" component={AddTechnicianScreen} />
          <Stack.Screen name="BuyMultiple" component={BuyMultipleScreen} />
          <Stack.Screen name="Enquiries" component={EnquiriesScreen} />
          <Stack.Screen name="EnquiryDetails" component={EnquiryDetailsScreen} />
          <Stack.Screen name="NewEnquiry" component={NewEnquiryScreen} />
          <Stack.Screen name="BillDashboard" component={BillDashboardScreen} />
          <Stack.Screen name="CreateInvoice" component={CreateInvoiceScreen} />
          <Stack.Screen name="SelectParty" component={SelectPartyScreen} />
          <Stack.Screen name="NewParty" component={NewPartyScreen} />
          <Stack.Screen name="AddItems" component={AddItemsScreen} />
          <Stack.Screen name="NewItem" component={NewItemScreen} />
          <Stack.Screen name="InvoiceSummary" component={InvoiceSummaryScreen} />
          <Stack.Screen name="InvoicePayment" component={InvoicePaymentScreen} />
          <Stack.Screen name="InvoicePreview" component={InvoicePreviewScreen} />
          <Stack.Screen name="PaymentInList" component={PaymentInListScreen} />
          <Stack.Screen name="RecordPayment" component={RecordPaymentScreen} />
          <Stack.Screen name="PaymentSuccess" component={PaymentSuccessScreen} />
          <Stack.Screen name="RechargeHome" component={RechargeHomeScreen} />
          <Stack.Screen name="MobileRecharge" component={MobileRechargeScreen} />
          <Stack.Screen name="RechargePlans" component={RechargePlansScreen} />
          <Stack.Screen name="DthRecharge" component={DthRechargeScreen} />
          <Stack.Screen name="RechargeReview" component={RechargeReviewScreen} />
          <Stack.Screen name="RechargeStatus" component={RechargeStatusScreen} />
          <Stack.Screen name="RechargeHistory" component={RechargeHistoryScreen} />
          <Stack.Screen name="Catalog" component={CatalogScreen} />
          <Stack.Screen name="CatalogItem" component={CatalogItemScreen} />
          <Stack.Screen name="MWallet" component={MWalletScreen} />
          <Stack.Screen name="ManualInvoice" component={ManualInvoiceScreen} />
          <Stack.Screen name="QuickBill" component={QuickBillScreen} />
          <Stack.Screen name="Purchases" component={PurchasesScreen} />
          <Stack.Screen name="Notes" component={NotesScreen} />
          <Stack.Screen name="Customers" component={CustomersScreen} />
          <Stack.Screen name="NoteEdit" component={NoteEditScreen} />
          </Stack.Group>}
        </Stack.Navigator>
      </NavigationContainer>
      <Modal visible={locked} animationType="none" onRequestClose={() => BackHandler.exitApp()}>
        <LockScreen name={user?.name ?? ''} onUnlock={() => setLocked(false)} onLogout={() => logout().finally(() => (setLocked(false), nav.isReady() && nav.reset({ index: 0, routes: [{ name: 'Login' }] })))} />
      </Modal>
      <UpdateRequired visible={outdated} />
    </SafeAreaProvider>
  );
}
