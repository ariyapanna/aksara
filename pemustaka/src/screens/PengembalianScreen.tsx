import { useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@react-native-vector-icons/ionicons";

import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import Text from "../components/Text";
import AppBar from "../components/AppBar";
import ReturnBookItem from "../components/ReturnBookItem";
import IdentityScanModal from "../components/IdentityScanModal";
import TransactionProcessingModal, { ProcessingStage } from "../components/TransactionProcessingModal";
import { IconButton } from "../components/IconButton";
import { useRfidBooks } from "../hooks/useRfidBooks";
import { errorMessageOf } from "../services/apiClient";
import { createReturn, lookupStudent, requestCapture } from "../services/libraryService";
import { LoanedBook, ReturnResult } from "../types/loan";
import { Student } from "../types/student";
import { SYSTEM_ERROR_MESSAGE } from "../utils/format";

// identity: scan QR → empty: tidak ada pinjaman → select: pilih buku → scan: letakkan buku → success
type Step = "identity" | "empty" | "select" | "scan" | "success";

export default function PengembalianScreen() {
  const navigation = useNavigation();
  const { books: rfidBooks } = useRfidBooks();

  const [step, setStep] = useState<Step>("identity");
  const [processingStage, setProcessingStage] = useState<ProcessingStage | null>(null);

  const [student, setStudent] = useState<Student | null>(null);
  const [activeLoans, setActiveLoans] = useState<LoanedBook[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [result, setResult] = useState<ReturnResult | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedLoans = activeLoans.filter(loan => selectedIds.includes(loan.loanItemId));
  const isDetected = (loan: LoanedBook) => rfidBooks.some(book => book.uid === loan.uid);
  const detectedCount = selectedLoans.filter(isDetected).length;
  const allDetected = selectedLoans.length > 0 && detectedCount === selectedLoans.length;

  // Scan QR → ambil buku yang masih dipinjam mahasiswa tersebut.
  const resolveIdentity = async (nim: string) => {
    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const lookup = await lookupStudent(nim);
      const loans = lookup.loanStatus.activeLoans;

      setStudent(lookup.student);
      setActiveLoans(loans);
      setSelectedIds([]);
      setStep(loans.length > 0 ? "select" : "empty");
    } catch (error) {
      setErrorMessage(errorMessageOf(error));
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleSelected = (loanItemId: string) => {
    setSelectedIds(current =>
      current.includes(loanItemId)
        ? current.filter(id => id !== loanItemId)
        : [...current, loanItemId],
    );
  };

  const handleSelectAll = () => {
    setSelectedIds(
      selectedIds.length === activeLoans.length ? [] : activeLoans.map(loan => loan.loanItemId),
    );
  };

  // Foto diambil otomatis oleh kamera Pi, lalu pengembalian langsung dicatat.
  const runReturn = async () => {
    if (!student) return;

    setErrorMessage(null);
    setProcessingStage("capturing");

    try {
      const { photoPath } = await requestCapture();

      setProcessingStage("saving");
      const returned = await createReturn(student.nim, selectedIds, photoPath);

      setResult(returned);
      setProcessingStage(null);
      setStep("success");
    } catch (error) {
      console.error('Transaksi gagal:', error);
      setErrorMessage(SYSTEM_ERROR_MESSAGE);
    }
  };

  const handleCancelProcessing = () => {
    setProcessingStage(null);
    setErrorMessage(null);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <AppBar title="Pengembalian" />

        {step === "empty" && student && (
          <View style={[styles.box, styles.boxCentered]}>
            <Ionicons name="library-outline" size={56} color={colors.primary} />
            <Text variant="subheading">Tidak Ada Pinjaman</Text>
            <Text variant="bodySmall" style={styles.centerText}>
              {student.name} tidak memiliki buku yang sedang dipinjam.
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

        {step === "select" && student && (
          <>
            <View style={styles.box}>
              <View style={styles.listHeader}>
                <Text variant="label">
                  {student.name} · Pilih buku yang dikembalikan
                </Text>
                <IconButton
                  name={selectedIds.length === activeLoans.length ? "square-outline" : "checkbox"}
                  label={selectedIds.length === activeLoans.length ? "Batal pilih" : "Pilih semua"}
                  labelPosition="right"
                  color={colors.primary}
                  backgroundColor={colors.primaryLight}
                  onPress={handleSelectAll}
                />
              </View>

              <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
                {activeLoans.map(loan => (
                  <ReturnBookItem
                    key={loan.loanItemId}
                    loan={loan}
                    mode="select"
                    selected={selectedIds.includes(loan.loanItemId)}
                    onPress={() => toggleSelected(loan.loanItemId)}
                  />
                ))}
              </ScrollView>
            </View>

            <View style={styles.footerRow}>
              <IconButton
                name="arrow-forward"
                label={`Lanjutkan (${selectedIds.length})`}
                labelPosition="left"
                color={colors.surface}
                backgroundColor={colors.primary}
                disabled={selectedIds.length === 0}
                onPress={() => setStep("scan")}
              />
            </View>
          </>
        )}

        {step === "scan" && (
          <>
            <View style={styles.box}>
              <View style={styles.listHeader}>
                <Text variant="label">
                  Letakkan buku di area pembaca RFID ({detectedCount}/{selectedLoans.length} terbaca)
                </Text>
              </View>

              <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
                {selectedLoans.map(loan => (
                  <ReturnBookItem
                    key={loan.loanItemId}
                    loan={loan}
                    mode="scan"
                    detected={isDetected(loan)}
                  />
                ))}
              </ScrollView>
            </View>

            {errorMessage && !processingStage && (
              <Text variant="bodySmall" style={styles.errorText}>{errorMessage}</Text>
            )}

            <View style={styles.footerSpread}>
              <IconButton
                name="arrow-back"
                label="Ubah pilihan"
                labelPosition="right"
                color={colors.primary}
                backgroundColor={colors.primaryLight}
                onPress={() => setStep("select")}
              />
              <IconButton
                name="return-down-back"
                label="Kembalikan"
                labelPosition="left"
                color={colors.surface}
                backgroundColor={colors.primary}
                disabled={!allDetected}
                onPress={runReturn}
              />
            </View>
          </>
        )}

        {step === "success" && result && student && (
          <View style={[styles.box, styles.boxCentered]}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={40} color={colors.surface} />
            </View>

            <Text variant="subheading">Pengembalian Berhasil</Text>
            <Text variant="bodySmall">
              {result.books.length} buku dikembalikan oleh {student.name}
            </Text>
            <Text variant="caption" style={styles.transactionId}>
              ID Transaksi: {result.returnId}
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

  box: {
    flex: 1,
    padding: spacing.lg,
    borderRadius: 24,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },

  boxCentered: {
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },

  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },

  list: {
    gap: spacing.sm,
  },

  centerText: {
    textAlign: 'center',
    maxWidth: 420,
    marginBottom: spacing.md,
  },

  footerRow: {
    alignItems: 'flex-end',
  },

  footerSpread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  errorText: {
    color: '#D14343',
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
});
