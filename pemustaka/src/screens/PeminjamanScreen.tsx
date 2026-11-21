import { useMemo, useState } from "react";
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
import IdentityScanModal from "../components/IdentityScanModal";
import OtpInput from "../components/OtpInput";
import TransactionProcessingModal, { ProcessingStage } from "../components/TransactionProcessingModal";
import { IconButton } from "../components/IconButton";
import { rfidBookToBook, useRfidBooks } from "../hooks/useRfidBooks";
import { ApiError, errorMessageOf, transactionErrorMessage } from "../services/apiClient";
import { createLoan, lookupStudent, requestCapture } from "../services/libraryService";
import { sendOtp, verifyOtp } from "../services/otpService";
import { LoanResult, LoanStatus } from "../types/loan";
import { Student } from "../types/student";
import { formatDate, maskEmail } from "../utils/format";

// identity: scan QR dulu → blocked: kuota habis → book: letakkan buku → otp → success
type Step = "identity" | "blocked" | "book" | "otp" | "success";

export default function PeminjamanScreen() {
  const navigation = useNavigation();
  const { books: rfidBooks } = useRfidBooks();

  const [step, setStep] = useState<Step>("identity");
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [processingStage, setProcessingStage] = useState<ProcessingStage | null>(null);

  const [student, setStudent] = useState<Student | null>(null);
  const [loanStatus, setLoanStatus] = useState<LoanStatus | null>(null);
  const [otpValue, setOtpValue] = useState("");
  // Bukti OTP benar dari backend (sekali pakai, berlaku 10 menit). Disimpan agar transaksi yang
  // gagal karena hal lain (mis. buku tidak cocok) bisa diulang tanpa meminta OTP baru.
  const [otpToken, setOtpToken] = useState<string | null>(null);
  const [transaction, setTransaction] = useState<LoanResult | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const detectedBooks = useMemo(() => rfidBooks.map(rfidBookToBook), [rfidBooks]);
  const borrowedBooks = detectedBooks.filter(book => book.isBorrowed);
  const availableBooks = detectedBooks.filter(book => !book.isBorrowed);

  const quota = loanStatus?.remainingQuota ?? 0;
  const overQuota = availableBooks.length > quota;
  const canContinue = availableBooks.length > 0 && !overQuota && borrowedBooks.length === 0;

  const warning =
    borrowedBooks.length > 0
      ? `Buku "${borrowedBooks[0].title}" sedang dipinjam. Angkat dari area pembaca.`
      : overQuota
        ? `Sisa kuota ${quota} buku. Angkat ${availableBooks.length - quota} buku dari area pembaca.`
        : null;

  // Cek mahasiswa sekaligus buku yang masih dipinjam dan sisa kuota.
  const resolveIdentity = async (nim: string) => {
    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const result = await lookupStudent(nim);

      setStudent(result.student);
      setLoanStatus(result.loanStatus);
      setStep(result.loanStatus.canBorrow ? "book" : "blocked");
    } catch (error) {
      setErrorMessage(errorMessageOf(error));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmLoan = async () => {
    if (!student) return;

    setShowConfirmModal(false);
    setErrorMessage(null);
    setOtpValue("");

    if (otpToken) {
      runLoan(otpToken);
      return;
    }

    setIsProcessing(true);

    try {
      await sendOtp(student.nim);
      setStep("otp");
    } catch (error) {
      setErrorMessage(errorMessageOf(error));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!student) return;

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const token = await verifyOtp(student.nim, otpValue);
      setOtpToken(token);
      setIsProcessing(false);
      runLoan(token);
    } catch (error) {
      // Pesan server menjelaskan sebabnya (salah, sisa percobaan, kedaluwarsa, dst.).
      setErrorMessage(errorMessageOf(error));
      setIsProcessing(false);
    }
  };

  const handleResendOtp = async () => {
    if (!student) return;

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      await sendOtp(student.nim);
      setOtpValue("");
    } catch (error) {
      setErrorMessage(errorMessageOf(error));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBackToBooks = () => {
    setOtpValue("");
    setErrorMessage(null);
    setStep("book");
  };

  // Foto diambil otomatis oleh kamera Pi, lalu transaksi langsung dicatat.
  const runLoan = async (token: string) => {
    if (!student) return;

    setErrorMessage(null);
    setProcessingStage("capturing");

    try {
      const { photoPath } = await requestCapture();

      setProcessingStage("saving");
      const result = await createLoan(
        student.nim,
        availableBooks.map(book => book.rfidTag),
        photoPath,
        token,
      );

      setOtpToken(null);
      setTransaction(result);
      setProcessingStage(null);
      setStep("success");
    } catch (error) {
      console.error('Transaksi gagal:', error);

      // Token hangus/kedaluwarsa: OTP harus diulang pada percobaan berikutnya.
      if (error instanceof ApiError && ['OTP_TOKEN_INVALID', 'OTP_REQUIRED'].includes(error.code)) {
        setOtpToken(null);
      }

      setErrorMessage(transactionErrorMessage(error));
    }
  };

  const handleCancelProcessing = () => {
    setProcessingStage(null);
    setErrorMessage(null);
    setOtpValue("");
    setStep("book");
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <AppBar title="Peminjaman" />

        {step === "blocked" && student && loanStatus && (
          <View style={[styles.scanBox, styles.scanBoxCentered]}>
            <Ionicons name="alert-circle" size={56} color="#D14343" />
            <Text variant="subheading">Batas Peminjaman Tercapai</Text>
            <Text variant="bodySmall" style={styles.centerText}>
              {student.name} masih meminjam {loanStatus.activeCount} dari maksimal{" "}
              {loanStatus.maxLoans} buku. Kembalikan buku terlebih dahulu.
            </Text>

            <View style={styles.actionRow}>
              <IconButton
                name="home"
                label="Selesai"
                labelPosition="left"
                color={colors.primary}
                backgroundColor={colors.primaryLight}
                onPress={() => navigation.navigate("Home")}
              />
              <IconButton
                name="return-down-back"
                label="Ke Pengembalian"
                labelPosition="left"
                color={colors.surface}
                backgroundColor={colors.primary}
                onPress={() => navigation.navigate("Pengembalian")}
              />
            </View>
          </View>
        )}

        {step === "book" && student && (
          <>
            <View style={[styles.scanBox, detectedBooks.length === 0 && styles.scanBoxCentered]}>
              {detectedBooks.length > 0 ? (
                <ScrollView
                  contentContainerStyle={styles.bookList}
                  showsVerticalScrollIndicator={false}
                >
                  <Text variant="caption" style={styles.quotaText}>
                    {student.name} · Sisa kuota peminjaman: {quota} buku
                  </Text>

                  {detectedBooks.map(book => (
                    <View key={book.rfidTag} style={book.isBorrowed && styles.borrowedBook}>
                      <BookCard book={book} />
                    </View>
                  ))}
                </ScrollView>
              ) : (
                <>
                  <Ripple />
                  <Text variant="subheading">Menunggu buku...</Text>
                  <Text variant="bodySmall">Letakan buku pada area pembaca RFID</Text>
                  <Text variant="caption" style={styles.quotaText}>
                    {student.name} · Sisa kuota peminjaman: {quota} buku
                  </Text>
                </>
              )}
            </View>

            {(warning || errorMessage) && (
              <Text variant="bodySmall" style={styles.errorText}>{warning ?? errorMessage}</Text>
            )}

            <View style={styles.footerRow}>
              <IconButton
                name="arrow-forward"
                label="Lanjutkan"
                labelPosition="left"
                color={colors.surface}
                backgroundColor={colors.primary}
                disabled={!canContinue || isProcessing}
                onPress={() => setShowConfirmModal(true)}
              />
            </View>
          </>
        )}

        {step === "otp" && student && (
          <View style={[styles.scanBox, styles.otpLayout]}>
            <View style={styles.otpInfoColumn}>
              <Ionicons name="mail-unread-outline" size={40} color={colors.primary} />

              <Text variant="subheading">Masukkan Kode OTP</Text>
              <Text variant="bodySmall" style={styles.otpDescription}>
                Halo {student.name}, kode verifikasi telah dikirim ke {maskEmail(student.email)}
              </Text>
            </View>

            <View style={styles.otpActionColumn}>
              <OtpInput value={otpValue} onChange={setOtpValue} hasError={!!errorMessage} />

              {errorMessage && !processingStage && (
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

                <Pressable onPress={handleBackToBooks}>
                  <Text variant="label" style={styles.linkText}>Kembali</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {step === "success" && transaction && student && (
          <View style={[styles.scanBox, styles.scanBoxCentered]}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={40} color={colors.surface} />
            </View>

            <Text variant="subheading">Peminjaman Berhasil</Text>
            <Text variant="bodySmall">
              {transaction.books.length} buku dipinjam atas nama {student.name}
            </Text>
            <Text variant="bodySmall">
              Harap dikembalikan sebelum {formatDate(transaction.dueAt)}
            </Text>
            <Text variant="caption" style={styles.transactionId}>
              ID Transaksi: {transaction.loanId}
            </Text>

            <IconButton
              name="home"
              label="Selesai"
              labelPosition="left"
              color={colors.surface}
              backgroundColor={colors.primary}
              onPress={() => navigation.navigate("Home")}
            />
          </View>
        )}
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={showConfirmModal}
        title="Konfirmasi Peminjaman"
        description={`Kamu akan meminjam ${availableBooks.length} buku berikut:`}
        confirmLabel="Konfirmasi"
        cancelLabel="Batal"
        onConfirm={handleConfirmLoan}
        onCancel={() => setShowConfirmModal(false)}
      >
        <View style={styles.confirmBookList}>
          {availableBooks.map(book => (
            <Text key={book.rfidTag} variant="bodySmall" numberOfLines={1}>
              • {book.title}
            </Text>
          ))}
        </View>
      </ConfirmModal>

      <IdentityScanModal
        visible={step === "identity"}
        isProcessing={isProcessing}
        errorMessage={errorMessage}
        onClose={() => navigation.goBack()}
        onQrScanned={resolveIdentity}
      />

      <TransactionProcessingModal
        stage={processingStage}
        errorMessage={errorMessage}
        onClose={handleCancelProcessing}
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

  borrowedBook: {
    opacity: 0.5,
  },

  quotaText: {
    color: colors.textSecondary,
  },

  centerText: {
    textAlign: 'center',
    maxWidth: 420,
  },

  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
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
