import { useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@react-native-vector-icons/ionicons";

import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import Text from "../components/Text";
import AppBar from "../components/AppBar";
import Ripple from "../components/Ripple";
import BookCard from "../components/BookCard";
import ConfirmModal from "../components/ConfirmModal";
import IdentityScanModal, { IdentityMethod, IdentitySubStep } from "../components/IdentityScanModal";
import OtpInput from "../components/OtpInput";
import { IconButton } from "../components/IconButton";
import { Book } from "../types/book";
import { Member } from "../types/member";
import {
  LoanTransaction,
  createLoanTransaction,
  findMemberByIdentity,
  sendOtp,
  verifyOtp,
} from "../services/mockLibraryService";

type Step = "book" | "otp" | "success";

// TODO: ganti dengan hasil scan dari device RFID sesungguhnya (BLE/WebSocket listener)
const MOCK_DETECTED_BOOKS: Book[] = [
  {
    rfidTag: "E280-1160-6000-0209-1234-5678",
    isbn: "978-602-03-3406-4",
    title: "Laskar Pelangi",
    author: "Andrea Hirata",
  },
  {
    rfidTag: "E280-1160-6000-0209-8765-4321",
    isbn: "978-979-22-3949-3",
    title: "Bumi Manusia",
    author: "Pramoedya Ananta Toer",
  },
];

// TODO: ganti dengan kode hasil scan KTM (RFID/NFC) sesungguhnya
const MOCK_IDENTITY_CODE = "2201234567";

export default function PeminjamanScreen() {
  const navigation = useNavigation();

  const [step, setStep] = useState<Step>("book");
  const [detectedBooks, setDetectedBooks] = useState<Book[]>([]);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const [showIdentityModal, setShowIdentityModal] = useState(false);
  const [identitySubStep, setIdentitySubStep] = useState<IdentitySubStep>("select");
  const [member, setMember] = useState<Member | null>(null);
  const [otpValue, setOtpValue] = useState("");
  const [transaction, setTransaction] = useState<LoanTransaction | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasDetectedBooks = detectedBooks.length > 0;

  const resetFlow = () => {
    setStep("book");
    setDetectedBooks([]);
    setShowIdentityModal(false);
    setIdentitySubStep("select");
    setMember(null);
    setOtpValue("");
    setTransaction(null);
    setErrorMessage(null);
  };

  const handleBooksDetected = (books: Book[]) => {
    setDetectedBooks(books);
  };

  const handleConfirmLoan = () => {
    setShowConfirmModal(false);
    setErrorMessage(null);
    setIdentitySubStep("select");
    setShowIdentityModal(true);
  };

  const handleSelectIdentityMethod = (method: IdentityMethod) => {
    setErrorMessage(null);
    setIdentitySubStep(method);
  };

  const handleBackToMethodSelect = () => {
    setErrorMessage(null);
    setIdentitySubStep("select");
  };

  const resolveIdentity = async (code: string) => {
    setIsProcessing(true);
    setErrorMessage(null);

    const foundMember = await findMemberByIdentity(code);

    if (!foundMember) {
      setErrorMessage("Data anggota tidak ditemukan. Coba scan ulang.");
      setIsProcessing(false);
      return;
    }

    setMember(foundMember);
    await sendOtp(foundMember.id);
    setIsProcessing(false);
    setShowIdentityModal(false);
    setStep("otp");
  };

  const handleSimulateIdentityScan = () => resolveIdentity(MOCK_IDENTITY_CODE);

  const handleQrScanned = (value: string) => resolveIdentity(value);

  const handleVerifyOtp = async () => {
    if (!member) return;

    setIsProcessing(true);
    setErrorMessage(null);

    const isValid = await verifyOtp(member.id, otpValue);

    if (!isValid) {
      setErrorMessage("Kode OTP salah. Silakan coba lagi.");
      setIsProcessing(false);
      return;
    }

    const createdTransaction = await createLoanTransaction(member.id, detectedBooks);
    setTransaction(createdTransaction);
    setIsProcessing(false);
    setStep("success");
  };

  const handleResendOtp = async () => {
    if (!member) return;
    setIsProcessing(true);
    await sendOtp(member.id);
    setIsProcessing(false);
  };

  const handleBackToIdentity = () => {
    setOtpValue("");
    setErrorMessage(null);
    setIdentitySubStep("select");
    setShowIdentityModal(true);
    setStep("book");
  };

  const handleFinish = () => {
    resetFlow();
    navigation.navigate("Home");
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <AppBar title="Peminjaman" />

        {step === "book" && (
          <>
            <View style={[styles.scanBox, !hasDetectedBooks && styles.scanBoxCentered]}>
              {hasDetectedBooks ? (
                <ScrollView
                  contentContainerStyle={styles.bookList}
                  showsVerticalScrollIndicator={false}
                >
                  {detectedBooks.map((book) => (
                    <BookCard key={book.rfidTag} book={book} />
                  ))}
                </ScrollView>
              ) : (
                <>
                  <Pressable onPress={() => handleBooksDetected(MOCK_DETECTED_BOOKS)}>
                    <Ripple />
                  </Pressable>
                  <Text variant="subheading">Menunggu buku...</Text>
                  <Text variant="bodySmall">Letakan buku pada area pembaca RFID</Text>
                </>
              )}
            </View>

            <View style={styles.footerRow}>
              <IconButton
                name="arrow-forward"
                label="Lanjutkan"
                labelPosition="left"
                color={colors.surface}
                backgroundColor={colors.primary}
                disabled={!hasDetectedBooks}
                onPress={() => setShowConfirmModal(true)}
              />
            </View>
          </>
        )}

        {step === "otp" && member && (
          <View style={[styles.scanBox, styles.otpLayout]}>
            <View style={styles.otpInfoColumn}>
              <Ionicons name="mail-unread-outline" size={40} color={colors.primary} />

              <Text variant="subheading">Masukkan Kode OTP</Text>
              <Text variant="bodySmall" style={styles.otpDescription}>
                Halo {member.name}, kode verifikasi telah dikirim ke {member.maskedContact}
              </Text>
            </View>

            <View style={styles.otpActionColumn}>
              <OtpInput value={otpValue} onChange={setOtpValue} hasError={!!errorMessage} />

              {errorMessage && (
                <Text variant="bodySmall" style={styles.errorText}>{errorMessage}</Text>
              )}

              <IconButton
                name="checkmark-circle"
                label={isProcessing ? "Memverifikasi..." : "Verifikasi"}
                labelPosition="left"
                color={colors.surface}
                backgroundColor={colors.primary}
                disabled={otpValue.length < 6 || isProcessing}
                onPress={handleVerifyOtp}
              />

              <View style={styles.otpLinkRow}>
                <Pressable onPress={handleResendOtp} disabled={isProcessing}>
                  <Text variant="label" style={styles.linkText}>Kirim ulang kode</Text>
                </Pressable>

                <Pressable onPress={handleBackToIdentity}>
                  <Text variant="label" style={styles.linkText}>Kembali</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {step === "success" && transaction && member && (
          <View style={[styles.scanBox, styles.scanBoxCentered]}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={40} color={colors.surface} />
            </View>

            <Text variant="subheading">Peminjaman Berhasil</Text>
            <Text variant="bodySmall">
              {transaction.books.length} buku dipinjam atas nama {member.name}
            </Text>
            <Text variant="caption" style={styles.transactionId}>
              ID Transaksi: {transaction.id}
            </Text>

            <IconButton
              name="home"
              label="Selesai"
              labelPosition="left"
              color={colors.surface}
              backgroundColor={colors.primary}
              onPress={handleFinish}
            />
          </View>
        )}
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={showConfirmModal}
        title="Konfirmasi Peminjaman"
        description={`Kamu akan meminjam ${detectedBooks.length} buku berikut:`}
        confirmLabel="Konfirmasi"
        cancelLabel="Batal"
        onConfirm={handleConfirmLoan}
        onCancel={() => setShowConfirmModal(false)}
      >
        <View style={styles.confirmBookList}>
          {detectedBooks.map((book) => (
            <Text key={book.rfidTag} variant="bodySmall" numberOfLines={1}>
              • {book.title}
            </Text>
          ))}
        </View>
      </ConfirmModal>

      <IdentityScanModal
        visible={showIdentityModal}
        subStep={identitySubStep}
        isProcessing={isProcessing}
        errorMessage={errorMessage}
        onSelectMethod={handleSelectIdentityMethod}
        onBackToSelect={handleBackToMethodSelect}
        onClose={() => setShowIdentityModal(false)}
        onSimulateKtmScan={handleSimulateIdentityScan}
        onQrScanned={handleQrScanned}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  content: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },

  scanBox: {
    flex: 1,
    padding: spacing.lg,
    borderRadius: 24,
    backgroundColor: colors.surface,
  },

  scanBoxCentered: {
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },

  bookList: {
    gap: spacing.sm,
  },

  footerRow: {
    alignItems: 'flex-end',
  },

  errorText: {
    color: '#D14343',
  },

  linkText: {
    color: colors.primary,
    textDecorationLine: 'underline',
  },

  otpLayout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxl,
  },

  otpInfoColumn: {
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: 280,
  },

  otpActionColumn: {
    alignItems: 'center',
    gap: spacing.md,
  },

  otpLinkRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },

  otpDescription: {
    color: colors.textSecondary,
    textAlign: 'center',
  },

  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },

  transactionId: {
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },

  confirmBookList: {
    gap: spacing.xs,
  },
});
