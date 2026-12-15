import React, { useEffect, useMemo, useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  Modal,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Linking,
  StatusBar as NativeStatusBar,
  AppState,
  useWindowDimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";

const STORAGE_KEY = "EV_CHARGE_DATA_V1";
const DEFAULT_CAPACITY_FACTOR = 1.10;
const CONTACT_EMAIL = "felixwill@live.com";
const PIX_KEY = "felixwill@live.com";
const FIRST_OPEN_KEY = "EV_CHARGE_FIRST_OPEN_AT_V1";
const DONATION_PROMPT_DISMISSED_KEY = "EV_CHARGE_DONATION_PROMPT_DISMISSED_V1";
const DONATION_QR = require("./assets/pix-qrcode.png");
const APP_VERSION = "1.3.1";
const VERSION_URL = "https://raw.githubusercontent.com/Deltan13/carga-exata-app/main/version.json";
const NOTIFICATIONS_URL = "https://raw.githubusercontent.com/Deltan13/carga-exata-app/main/notifications.json";
const SEEN_ANNOUNCEMENTS_KEY = "EV_CHARGE_SEEN_ANNOUNCEMENTS_V1";
const APK_MIME_TYPE = "application/vnd.android.package-archive";
const compareVersions = (left, right) => {
  const a = String(left || "0").split(".").map((part) => Number(part) || 0);
  const b = String(right || "0").split(".").map((part) => Number(part) || 0);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] || 0) - (b[index] || 0);
    if (difference !== 0) return difference;
  }
  return 0;
};
const INSTAGRAM_URL = "https://www.instagram.com/FelixWilly/";
const money = (value) =>
  Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
const decimal = (value, digits = 2) =>
  Number(value || 0).toFixed(digits).replace(".", ",");
const num = (value) => {
  const parsed = Number(String(value ?? "").trim().replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
};
// Arredonda sempre para cima em centavos, com pequena tolerância para erros binários.
const ceilCent = (value) => Math.ceil((Math.max(0, value) - 1e-9) * 100) / 100;
const makeId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const initialData = {
  vehicles: [{ id: "v1", name: "Geely EX2", capacity: "39.4" }],
  stations: [{ id: "s1", name: "Meu eletroposto", price: "2.09", activation: "0" }],
  selectedVehicle: "v1",
  selectedStation: "s1",
  history: [],
};

function Field({ label, value, onChangeText, keyboardType = "decimal-pad", hint, wide = false }) {
  return (
    <View style={[styles.field, wide && styles.fieldWide]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={String(value ?? "")}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        style={[styles.input, wide && styles.inputWide]}
        placeholder="0"
        placeholderTextColor="#84919B"
        selectTextOnFocus
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

function Button({ title, onPress, secondary = false, compact = false, disabled = false }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      style={[
        styles.button,
        secondary && styles.buttonSecondary,
        compact && styles.buttonCompact,
        disabled && styles.buttonDisabled,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          secondary && styles.buttonSecondaryText,
          compact && styles.buttonTextCompact,
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function Choice({ title, selected, onPress, large = false }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[styles.choice, selected && styles.choiceSelected, large && styles.choiceLarge]}
    >
      <Text
        numberOfLines={1}
        style={[styles.choiceText, selected && styles.choiceTextSelected, large && styles.choiceTextLarge]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function Section({ title, children, wide = false }) {
  return (
    <View style={[styles.section, wide && styles.sectionWide]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function ResultCard({ calc, balance, wide = false, invalidReason, onCopy }) {
  return (
    <View style={[styles.result, wide && styles.resultWide]}>
      <Text style={styles.resultLabel}>VALOR A ADICIONAR AO APLICATIVO</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.resultValue, wide && styles.resultValueWide]}>
        {invalidReason ? "—" : money(calc.topup)}
      </Text>
      {invalidReason ? <Text style={styles.resultError}>{invalidReason}</Text> : (
        <TouchableOpacity onPress={onCopy} activeOpacity={0.82} style={styles.copyButton}>
          <Text style={styles.copyButtonText}>▢  Copiar valor</Text>
        </TouchableOpacity>
      )}
      <View style={styles.resultDivider} />
      <View style={styles.resultLine}>
        <Text style={styles.resultSmall}>Energia estimada</Text>
        <Text style={styles.resultSmallStrong}>{decimal(calc.energy)} kWh</Text>
      </View>
      <View style={styles.resultLine}>
        <Text style={styles.resultSmall}>Custo estimado</Text>
        <Text style={styles.resultSmallStrong}>{money(calc.total)}</Text>
      </View>
      <View style={styles.resultLine}>
        <Text style={styles.resultSmall}>Saldo disponível descontado</Text>
        <Text style={styles.resultSmallStrong}>{money(Math.max(0, num(balance)))}</Text>
      </View>
      <View style={styles.resultLine}>
        <Text style={styles.resultSmall}>Capacidade considerada</Text>
        <Text style={styles.resultSmallStrong}>{decimal(calc.adjustedCapacity)} kWh</Text>
      </View>
      <View style={styles.resultLine}>
        <Text style={styles.resultSmall}>Fator aplicado</Text>
        <Text style={styles.resultSmallStrong}>{decimal(calc.appliedFactor, 3)}</Text>
      </View>

    </View>
  );
}

export default function App() {
  const { width, height } = useWindowDimensions();
  const automotive = width >= 850 && width > height;

  const [data, setData] = useState(initialData);
  const [loaded, setLoaded] = useState(false);
  const [donationPromptVisible, setDonationPromptVisible] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [announcementInfo, setAnnouncementInfo] = useState(null);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [tab, setTab] = useState("calc");
  const [socStart, setSocStart] = useState("25");
  const [socEnd, setSocEnd] = useState("80");
  const [balance, setBalance] = useState("0");
  const [vehicleName, setVehicleName] = useState("");
  const [vehicleCapacity, setVehicleCapacity] = useState("");
  const [stationName, setStationName] = useState("");
  const [stationPrice, setStationPrice] = useState("");
  const [stationFee, setStationFee] = useState("0");
  const [calValue, setCalValue] = useState("");
  const [calKwh, setCalKwh] = useState("");
  const [calStart, setCalStart] = useState("25");
  const [calEnd, setCalEnd] = useState("80");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw && active) {
          const saved = JSON.parse(raw);
          setData({
            ...initialData,
            ...saved,
            vehicles: Array.isArray(saved.vehicles) && saved.vehicles.length ? saved.vehicles : initialData.vehicles,
            stations: Array.isArray(saved.stations) && saved.stations.length ? saved.stations : initialData.stations,
            history: Array.isArray(saved.history) ? saved.history : [],
          });
        }
      } catch (error) {
        // Se os dados antigos estiverem ilegíveis, o app continua com os dados iniciais.
      } finally {
        if (active) setLoaded(true);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
  }, [data, loaded]);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    (async () => {
      try {
        const [firstOpen, dismissed] = await Promise.all([
          AsyncStorage.getItem(FIRST_OPEN_KEY),
          AsyncStorage.getItem(DONATION_PROMPT_DISMISSED_KEY),
        ]);
        const now = Date.now();
        if (!firstOpen) {
          await AsyncStorage.setItem(FIRST_OPEN_KEY, String(now));
          return;
        }
        const elapsed = now - Number(firstOpen);
        if (active && dismissed !== "1" && Number.isFinite(elapsed) && elapsed >= 7 * 24 * 60 * 60 * 1000) {
          setDonationPromptVisible(true);
        }
      } catch (error) {
        // A falha no controle do convite não interfere nas funções principais do aplicativo.
      }
    })();
    return () => { active = false; };
  }, [loaded]);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    const checkRemoteContent = async () => {
      try {
        const [versionResponse, noticesResponse] = await Promise.all([
          fetch(`${VERSION_URL}?t=${Date.now()}`),
          fetch(`${NOTIFICATIONS_URL}?t=${Date.now()}`),
        ]);
        if (versionResponse.ok) {
          const remoteVersion = await versionResponse.json();
          if (active && remoteVersion?.latestVersion && remoteVersion?.apkUrl && compareVersions(remoteVersion.latestVersion, APP_VERSION) > 0) {
            setUpdateInfo(remoteVersion);
          }
        }
        if (noticesResponse.ok) {
          const noticesData = await noticesResponse.json();
          const notices = Array.isArray(noticesData?.items) ? noticesData.items : [];
          const seen = JSON.parse((await AsyncStorage.getItem(SEEN_ANNOUNCEMENTS_KEY)) || "[]");
          const now = Date.now();
          const nextNotice = notices.find((item) => {
            if (!item?.id || !item?.title || !item?.message || item.active !== true || seen.includes(item.id)) return false;
            const starts = item.startsAt ? new Date(item.startsAt).getTime() : 0;
            const ends = item.endsAt ? new Date(item.endsAt).getTime() : Number.POSITIVE_INFINITY;
            return now >= starts && now <= ends;
          });
          if (active && nextNotice) setAnnouncementInfo(nextNotice);
        }
      } catch (error) {
        // Falhas de rede não impedem o uso normal do aplicativo.
      }
    };
    checkRemoteContent();
    const interval = setInterval(checkRemoteContent, 6 * 60 * 60 * 1000);
    const appStateSubscription = AppState.addEventListener("change", (state) => {
      if (state === "active") checkRemoteContent();
    });
    return () => {
      active = false;
      clearInterval(interval);
      appStateSubscription.remove();
    };
  }, [loaded]);

  const vehicle = data.vehicles.find((item) => item.id === data.selectedVehicle) || data.vehicles[0];
  const station = data.stations.find((item) => item.id === data.selectedStation) || data.stations[0];
  const startValue = num(socStart);
  const endValue = num(socEnd);
  const invalidReason =
    startValue < 0 || startValue > 100 || endValue < 0 || endValue > 100
      ? "Informe percentuais entre 0% e 100%."
      : endValue < startValue
        ? "A saída desejada precisa ser maior ou igual à chegada."
        : num(vehicle?.capacity) <= 0
          ? "Cadastre uma capacidade de bateria válida."
          : num(station?.price) <= 0
            ? "Informe um preço por kWh maior que zero."
            : num(station?.activation) < 0
              ? "A taxa de ativação não pode ser negativa."
              : null;

  const calc = useMemo(() => {
    const capacity = num(vehicle?.capacity);
    const delta = Math.max(0, num(socEnd) - num(socStart));
    const appliedFactor = num(vehicle?.calibrationFactor) > 0 ? num(vehicle.calibrationFactor) : DEFAULT_CAPACITY_FACTOR;
    const adjustedCapacity = capacity * appliedFactor;
    const energy = adjustedCapacity * delta / 100;
    const total = energy * num(station?.price) + Math.max(0, num(station?.activation));
    const remaining = Math.max(0, num(balance));
    const topup = ceilCent(Math.max(0, total - remaining));
    return { capacity, appliedFactor, adjustedCapacity, delta, energy, total, topup };
  }, [vehicle, station, socStart, socEnd, balance]);

  function addVehicle() {
    if (!vehicleName.trim() || num(vehicleCapacity) <= 0) {
      Alert.alert("Dados incompletos", "Informe o nome e uma capacidade de bateria válida.");
      return;
    }
    const item = { id: makeId(), name: vehicleName.trim(), capacity: String(num(vehicleCapacity)), calibrationFactor: DEFAULT_CAPACITY_FACTOR };
    setData((current) => ({ ...current, vehicles: [...current.vehicles, item], selectedVehicle: item.id }));
    setVehicleName("");
    setVehicleCapacity("");
  }

  function addStation() {
    if (!stationName.trim() || num(stationPrice) <= 0 || num(stationFee) < 0) {
      Alert.alert("Dados incompletos", "Informe o nome, um preço por kWh válido e uma taxa não negativa.");
      return;
    }
    const item = {
      id: makeId(),
      name: stationName.trim(),
      price: String(num(stationPrice)),
      activation: String(num(stationFee)),
    };
    setData((current) => ({ ...current, stations: [...current.stations, item], selectedStation: item.id }));
    setStationName("");
    setStationPrice("");
    setStationFee("0");
  }

  function saveCalibration() {
    const actualValue = num(calValue);
    const measuredKwh = num(calKwh);
    const delta = num(calEnd) - num(calStart);
    if (actualValue <= 0 || measuredKwh <= 0 || num(vehicle?.capacity) <= 0 || delta <= 0 || num(calStart) < 0 || num(calEnd) > 100) {
      Alert.alert("Dados incompletos", "Confira os percentuais, a energia medida e o valor efetivamente cobrado.");
      return;
    }
    const nominalEnergy = num(vehicle.capacity) * delta / 100;
    const observedFactor = measuredKwh / nominalEnergy;
    if (observedFactor < 0.70 || observedFactor > 1.60) {
      Alert.alert("Resultado fora do esperado", "O fator calculado ficou muito distante do padrão. Confira a capacidade da bateria, os percentuais e os kWh informados antes de registrar.");
      return;
    }
    const record = {
      id: makeId(),
      date: new Date().toISOString(),
      type: "calibration",
      vehicleId: vehicle.id,
      station: station?.name || "Eletroposto",
      vehicle: vehicle?.name || "Veículo",
      actualValue,
      kwh: measuredKwh,
      start: num(calStart),
      end: num(calEnd),
      nominalEnergy,
      observedFactor,
    };
    setData((current) => ({ ...current, history: [record, ...current.history] }));
    setCalValue("");
    setCalKwh("");
    const currentFactor = num(vehicle?.calibrationFactor) > 0 ? num(vehicle.calibrationFactor) : DEFAULT_CAPACITY_FACTOR;
    Alert.alert(
      "Calibração registrada",
      `Fator observado: ${decimal(observedFactor, 3)}.\n\nFator atualmente aplicado: ${decimal(currentFactor, 3)}.\n\nDeseja usar o novo fator nos próximos cálculos de ${vehicle.name}?`,
      [
        { text: "Manter atual", style: "cancel" },
        { text: "Aplicar novo fator", onPress: () => setData((current) => ({
          ...current,
          vehicles: current.vehicles.map((item) => item.id === vehicle.id ? { ...item, calibrationFactor: observedFactor } : item),
        })) },
      ]
    );
  }

  async function downloadAndInstallUpdate() {
    if (Platform.OS !== "android" || !updateInfo?.apkUrl) {
      Alert.alert("Atualização indisponível", "A instalação automática está disponível apenas no Android.");
      return;
    }
    setDownloadingUpdate(true);
    try {
      const targetUri = `${FileSystem.cacheDirectory}carga-exata-${updateInfo.latestVersion}.apk`;
      const download = await FileSystem.downloadAsync(updateInfo.apkUrl, targetUri);
      if (download.status !== 200) throw new Error(`Download HTTP ${download.status}`);
      const contentUri = await FileSystem.getContentUriAsync(download.uri);
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
        data: contentUri,
        type: APK_MIME_TYPE,
        flags: 1,
      });
    } catch (error) {
      Alert.alert(
        "Não foi possível iniciar a instalação",
        "O Android pode exigir que você autorize a instalação de aplicativos baixados por esta fonte. Você também pode baixar o APK pela página de releases do GitHub.",
        [
          { text: "Fechar", style: "cancel" },
          { text: "Abrir configurações", onPress: () => IntentLauncher.startActivityAsync("android.settings.MANAGE_UNKNOWN_APP_SOURCES", { data: "package:br.com.evcharge.app" }).catch(() => {}) },
          { text: "Abrir GitHub", onPress: () => Linking.openURL(updateInfo.apkUrl).catch(() => {}) },
        ]
      );
    } finally {
      setDownloadingUpdate(false);
    }
  }

  async function dismissAnnouncement() {
    if (announcementInfo?.id) {
      try {
        const seen = JSON.parse((await AsyncStorage.getItem(SEEN_ANNOUNCEMENTS_KEY)) || "[]");
        if (!seen.includes(announcementInfo.id)) {
          await AsyncStorage.setItem(SEEN_ANNOUNCEMENTS_KEY, JSON.stringify([...seen, announcementInfo.id]));
        }
      } catch (error) {}
    }
    setAnnouncementInfo(null);
  }

  function openContactEmail(subject = "Contato - Carga Exata") {
    const url = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;
    Linking.openURL(url).catch(() => Alert.alert("E-mail indisponível", `Envie sua mensagem para ${CONTACT_EMAIL}.`));
  }

  function openSuggestionEmail() {
    const subject = encodeURIComponent("Sugestão ou problema - Carga Exata");
    const body = encodeURIComponent("Categoria: \n\nDescreva sua sugestão ou problema: \n\nModelo do aparelho e versão do app (opcional): ");
    Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`).catch(() => Alert.alert("E-mail indisponível", `Envie sua mensagem para ${CONTACT_EMAIL}.`));
  }

  function resetVehicleFactor(item) {
    Alert.alert("Restaurar ajuste padrão", `Voltar o fator de ${item.name} para 1,10?`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Restaurar", onPress: () => setData((current) => ({
        ...current,
        vehicles: current.vehicles.map((entry) => entry.id === item.id ? { ...entry, calibrationFactor: DEFAULT_CAPACITY_FACTOR } : entry),
      })) },
    ]);
  }

  function saveEstimate() {
    if (invalidReason) {
      Alert.alert("Confira os dados", invalidReason);
      return;
    }
    const record = {
      id: makeId(),
      date: new Date().toISOString(),
      type: "estimate",
      vehicle: vehicle?.name,
      station: station?.name,
      pricePerKwh: num(station?.price),
      activationFee: num(station?.activation),
      start: startValue,
      end: endValue,
      energy: calc.energy,
      total: calc.total,
      balance: Math.max(0, num(balance)),
      topup: calc.topup,
    };
    setData((current) => ({ ...current, history: [record, ...current.history] }));
    Alert.alert("Salvo", "Estimativa adicionada ao histórico.");
  }

  function removeVehicle(item) {
    if (data.vehicles.length <= 1) {
      Alert.alert("Atenção", "Mantenha pelo menos um veículo cadastrado.");
      return;
    }
    Alert.alert("Excluir veículo", `Excluir ${item.name}?`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: () => setData((current) => {
        const remaining = current.vehicles.filter((entry) => entry.id !== item.id);
        return { ...current, vehicles: remaining, selectedVehicle: current.selectedVehicle === item.id ? remaining[0].id : current.selectedVehicle };
      }) },
    ]);
  }

  function removeStation(item) {
    if (data.stations.length <= 1) {
      Alert.alert("Atenção", "Mantenha pelo menos um eletroposto cadastrado.");
      return;
    }
    Alert.alert("Excluir eletroposto", `Excluir ${item.name}?`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: () => setData((current) => {
        const remaining = current.stations.filter((entry) => entry.id !== item.id);
        return { ...current, stations: remaining, selectedStation: current.selectedStation === item.id ? remaining[0].id : current.selectedStation };
      }) },
    ]);
  }

  const tabs = [
    ["calc", "Calcular"],
    ["vehicles", "Veículos"],
    ["stations", "Postos"],
    ["history", "Calibração"],
    ["info", "Informações"],
  ];

  const calculatorControls = (
    <View style={[styles.calculatorControls, automotive && styles.calculatorControlsWide]}>
      <View style={styles.selectorBlock}>
        <Text style={styles.sectionTitle}>VEÍCULO</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {data.vehicles.map((item) => (
            <Choice
              key={item.id}
              large={automotive}
              title={`${item.name} · ${item.capacity} kWh`}
              selected={item.id === data.selectedVehicle}
              onPress={() => setData((current) => ({ ...current, selectedVehicle: item.id }))}
            />
          ))}
        </ScrollView>
      </View>
      <View style={styles.selectorBlock}>
        <Text style={styles.sectionTitle}>ELETROPOSTO</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {data.stations.map((item) => (
            <Choice
              key={item.id}
              large={automotive}
              title={`${item.name} · ${money(num(item.price))}/kWh`}
              selected={item.id === data.selectedStation}
              onPress={() => setData((current) => ({ ...current, selectedStation: item.id }))}
            />
          ))}
        </ScrollView>
      </View>
      <View style={[styles.card, automotive && styles.cardWide]}>
        <Text style={[styles.cardTitle, automotive && styles.cardTitleWide]}>Nível de bateria</Text>
        <View style={styles.inputRow}>
          <Field wide={automotive} label="Chegada (%)" value={socStart} onChangeText={setSocStart} />
          <Field wide={automotive} label="Saída desejada (%)" value={socEnd} onChangeText={setSocEnd} />
        </View>
        <View style={styles.inputRow}>
          <Field
            wide={automotive}
            label="Preço por kWh (R$)"
            value={station?.price ?? ""}
            onChangeText={(value) => setData((current) => ({
              ...current,
              stations: current.stations.map((item) => item.id === station?.id ? { ...item, price: value } : item),
            }))}
          />
          <Field
            wide={automotive}
            label="Taxa de ativação (R$)"
            value={station?.activation ?? "0"}
            onChangeText={(value) => setData((current) => ({
              ...current,
              stations: current.stations.map((item) => item.id === station?.id ? { ...item, activation: value } : item),
            }))}
          />
        </View>
        <View style={styles.inputRow}>
          <Field wide={automotive} label="Saldo atual no app (R$)" value={balance} onChangeText={setBalance} />
          <View style={styles.field} />
        </View>
      </View>
    </View>
  );

  async function copyTopup() {
    if (invalidReason) return;
    try {
      await Clipboard.setStringAsync(calc.topup.toFixed(2).replace(".", ","));
      Alert.alert("Valor copiado", `${money(calc.topup)} foi copiado para a área de transferência.`);
    } catch (error) {
      Alert.alert("Não foi possível copiar", "Tente novamente.");
    }
  }

  const calculatorResult = (
    <View style={[styles.calculatorResult, automotive && styles.calculatorResultWide]}>
      <ResultCard calc={calc} balance={balance} wide={automotive} invalidReason={invalidReason} onCopy={copyTopup} />
      <Button title="Salvar estimativa no histórico" onPress={saveEstimate} disabled={!!invalidReason} />

    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <NativeStatusBar barStyle="dark-content" backgroundColor="#F4F7F8" translucent={false} />
      <View
        style={[
          styles.header,
          { paddingTop: Platform.OS === "android" ? (NativeStatusBar.currentHeight || 24) + 6 : 10 },
          automotive && styles.headerWide,
        ]}
      >
        <View>
          <Text style={[styles.brand, automotive && styles.brandWide]}>Carga <Text style={styles.brandAccent}>Exata</Text></Text>
          <Text style={[styles.subtitle, automotive && styles.subtitleWide]}>Calculadora inteligente de recarga</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setTab("donate")}
            activeOpacity={0.82}
            style={[styles.supportHeaderButton, automotive && styles.supportHeaderButtonWide]}
            accessibilityRole="button"
            accessibilityLabel="Apoiar a causa"
          >
            <Text style={[styles.supportHeaderButtonText, automotive && styles.supportHeaderButtonTextWide]}>♡ Apoiar a causa</Text>
          </TouchableOpacity>
          <View style={[styles.bolt, automotive && styles.boltWide]}>
            <Text style={{ fontSize: automotive ? 30 : 22 }}>⚡</Text>
          </View>
        </View>
      </View>
      <View style={[styles.nav, automotive && styles.navWide]}>
        {tabs.map(([key, label]) => (
          <TouchableOpacity
            key={key}
            onPress={() => setTab(key)}
            style={[styles.navItem, automotive && styles.navItemWide, tab === key && styles.navActive]}
          >
            <Text style={[styles.navText, automotive && styles.navTextWide, tab === key && styles.navTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[styles.content, automotive && styles.contentWide]} keyboardShouldPersistTaps="handled">
          {tab === "calc" && (
            <>
              <View style={styles.pageHeading}>
                <Text style={[styles.pageTitle, automotive && styles.pageTitleWide]}>Calculadora de recarga</Text>
                <Text style={[styles.muted, automotive && styles.mutedWide]}>Selecione o veículo e o eletroposto para calcular o crédito necessário.</Text>
              </View>
              {automotive ? (
                <View style={styles.wideCalculatorLayout}>
                  {calculatorControls}
                  {calculatorResult}
                </View>
              ) : (
                <>
                  {calculatorControls}
                  {calculatorResult}
                </>
              )}
            </>
          )}

          {tab === "vehicles" && (
            <>
              <Text style={[styles.pageTitle, automotive && styles.pageTitleWide]}>Meus veículos</Text>
              <Text style={styles.muted}>Cadastre seus veículos e alterne entre eles na calculadora.</Text>
              {data.vehicles.map((item) => (
                <View key={item.id} style={styles.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.name}</Text>
                    <Text style={styles.muted}>{item.capacity} kWh · fator {decimal(num(item.calibrationFactor) || DEFAULT_CAPACITY_FACTOR, 3)}</Text>
                    <Button title="Restaurar padrão" secondary compact onPress={() => resetVehicleFactor(item)} />
                  </View>
                  <Button title="Excluir" secondary compact onPress={() => removeVehicle(item)} />
                </View>
              ))}
              <Section title="ADICIONAR VEÍCULO">
                <Field label="Nome ou modelo" value={vehicleName} onChangeText={setVehicleName} keyboardType="default" />
                <Field label="Capacidade nominal da bateria (kWh)" value={vehicleCapacity} onChangeText={setVehicleCapacity} />
                <Button title="Adicionar veículo" onPress={addVehicle} />
              </Section>
            </>
          )}

          {tab === "stations" && (
            <>
              <Text style={[styles.pageTitle, automotive && styles.pageTitleWide]}>Eletropostos</Text>
              <Text style={styles.muted}>Salve os preços e as taxas para agilizar os próximos cálculos.</Text>
              {data.stations.map((item) => (
                <View key={item.id} style={styles.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.name}</Text>
                    <Text style={styles.muted}>{money(num(item.price))}/kWh · ativação {money(num(item.activation))}</Text>
                  </View>
                  <Button title="Excluir" secondary compact onPress={() => removeStation(item)} />
                </View>
              ))}
              <Section title="ADICIONAR ELETROPOSTO">
                <Field label="Nome do local ou rede" value={stationName} onChangeText={setStationName} keyboardType="default" />
                <Field label="Preço por kWh (R$)" value={stationPrice} onChangeText={setStationPrice} />
                <Field label="Taxa de ativação (R$)" value={stationFee} onChangeText={setStationFee} />
                <Button title="Adicionar eletroposto" onPress={addStation} />
              </Section>
            </>
          )}

          {tab === "info" && (
            <>
              <Text style={[styles.pageTitle, automotive && styles.pageTitleWide]}>Informações</Text>
              <Text style={styles.muted}>Conheça o Carga Exata e entenda como estimamos o crédito necessário para sua recarga.</Text>

              <Section title="COMO O CÁLCULO FUNCIONA">
                <View style={styles.infoCard}>
                  <Text style={styles.itemTitle}>1. Capacidade considerada</Text>
                  <Text style={styles.infoText}>O aplicativo utiliza o fator de ajuste individual do veículo. Novos veículos começam com o padrão 1,10 (10%). Após registrar uma calibração, você pode confirmar a aplicação do fator observado.</Text>
                  <Text style={styles.infoFormula}>Capacidade nominal × fator do veículo</Text>
                </View>
                <View style={styles.infoCard}>
                  <Text style={styles.itemTitle}>2. Energia estimada</Text>
                  <Text style={styles.infoText}>Calculada pela diferença entre o percentual de bateria desejado e o percentual de chegada, aplicada à capacidade ajustada.</Text>
                  <Text style={styles.infoFormula}>Capacidade ajustada × diferença de carga (%)</Text>
                </View>
                <View style={styles.infoCard}>
                  <Text style={styles.itemTitle}>3. Custo e valor a adicionar</Text>
                  <Text style={styles.infoText}>O custo inclui a energia estimada multiplicada pelo preço do kWh, mais a taxa de ativação. Depois, o saldo já disponível no aplicativo é descontado.</Text>
                  <Text style={styles.infoFormula}>Energia × preço do kWh + taxa − saldo</Text>
                </View>
                <View style={styles.infoCard}>
                  <Text style={styles.itemTitle}>4. Arredondamento</Text>
                  <Text style={styles.infoText}>O valor a adicionar é arredondado sempre para cima, até o próximo centavo, para reduzir o risco de colocar crédito insuficiente por arredondamento.</Text>
                </View>
              </Section>

              <Section title="SOBRE O FATOR DE AJUSTE">
                <Text style={styles.infoText}>O fator padrão de 1,10 é uma margem empírica. Quando você registra uma calibração, o aplicativo compara a energia medida pelo carregador com a variação percentual da bateria. O novo fator só passa a ser utilizado se você confirmar.</Text>
                <Text style={styles.infoText}>O consumo e o valor efetivamente cobrados podem variar conforme o veículo, o carregador, a temperatura, as condições da bateria e o processo de recarga. Use o resultado como estimativa, não como garantia do valor final.</Text>
              </Section>

              <Section title="DADOS E CALIBRAÇÃO">
                <Text style={styles.infoText}>Veículos, eletropostos e histórico ficam salvos localmente neste aparelho. Cada veículo mantém seu próprio fator. Você pode restaurar o padrão 1,10 na aba Veículos.</Text>
              </Section>

              <Section title="SOBRE O CARGA EXATA">
                <View style={styles.infoCard}>
                  <Text style={styles.itemTitle}>Carga Exata</Text>
                  <Text style={styles.infoText}>Uma ferramenta independente para estimar o crédito necessário em recargas de veículos elétricos.</Text>
                  <Text style={styles.infoText}>Instagram: @FelixWilly</Text>
                  <Button title="Abrir Instagram" secondary onPress={() => Linking.openURL(INSTAGRAM_URL).catch(() => Alert.alert("Não foi possível abrir", INSTAGRAM_URL))} />
                  <Text style={styles.infoText}>E-mail: {CONTACT_EMAIL}</Text>
                  <Button title="Enviar e-mail" secondary onPress={() => openContactEmail()} />
                  <Button title="Sugestões e melhorias" onPress={openSuggestionEmail} />
                </View>
              </Section>

              <Section title="APOIE O PROJETO">
                <View style={styles.infoCard}>
                  <Text style={styles.itemTitle}>Ajude a manter o Carga Exata</Text>
                  <Text style={styles.infoText}>Se o aplicativo é útil para você, considere contribuir voluntariamente para apoiar sua manutenção e evolução. A contribuição é opcional.</Text>
                  <Image source={DONATION_QR} style={styles.pixQr} resizeMode="contain" />
                  <Text style={styles.pixHolder}>Felix Willyams Cavalcante da Silva</Text>
                  <Text style={styles.muted}>Brasília · DF</Text>
                  <Text style={styles.infoText}>Chave Pix (e-mail)</Text>
                  <Text selectable style={styles.pixKey}>{PIX_KEY}</Text>
                  <Button title="Copiar chave Pix" onPress={async () => {
                    try {
                      await Clipboard.setStringAsync(PIX_KEY);
                      Alert.alert("Chave Pix copiada", "Agora é só colar no aplicativo do seu banco.");
                    } catch (error) {
                      Alert.alert("Não foi possível copiar", `Use a chave ${PIX_KEY}.`);
                    }
                  }} />
                </View>
              </Section>
            </>
          )}

          {tab === "donate" && (
            <>
              <Text style={[styles.pageTitle, automotive && styles.pageTitleWide]}>Apoiar a causa</Text>
              <Text style={styles.muted}>Sua contribuição voluntária ajuda a manter e evoluir o Carga Exata.</Text>
              <Section title="APOIE O PROJETO">
                <View style={styles.infoCard}>
                  <Text style={styles.itemTitle}>Ajude a manter o Carga Exata</Text>
                  <Text style={styles.infoText}>Se o aplicativo é útil para você, considere contribuir voluntariamente para apoiar sua manutenção e evolução. A contribuição é opcional.</Text>
                  <Image source={DONATION_QR} style={styles.pixQr} resizeMode="contain" />
                  <Text style={styles.pixHolder}>Felix Willyams Cavalcante da Silva</Text>
                  <Text style={styles.muted}>Brasília · DF</Text>
                  <Text style={styles.infoText}>Chave Pix (e-mail)</Text>
                  <Text selectable style={styles.pixKey}>{PIX_KEY}</Text>
                  <Button title="Copiar chave Pix" onPress={async () => {
                    try {
                      await Clipboard.setStringAsync(PIX_KEY);
                      Alert.alert("Chave Pix copiada", "Agora é só colar no aplicativo do seu banco.");
                    } catch (error) {
                      Alert.alert("Não foi possível copiar", `Use a chave ${PIX_KEY}.`);
                    }
                  }} />
                </View>
              </Section>
            </>
          )}

          {tab === "history" && (
            <>
              <Text style={[styles.pageTitle, automotive && styles.pageTitleWide]}>Histórico e calibração</Text>
              <Text style={styles.muted}>Registre recargas reais para comparar o consumo observado com a estimativa.</Text>
              <Section title="NOVA CALIBRAÇÃO">
                <Field label="Bateria inicial (%)" value={calStart} onChangeText={setCalStart} />
                <Field label="Bateria final (%)" value={calEnd} onChangeText={setCalEnd} />
                <Field label="Energia fornecida pelo carregador (kWh)" value={calKwh} onChangeText={setCalKwh} />
                <Field label="Valor efetivamente cobrado (R$)" value={calValue} onChangeText={setCalValue} />
                <Text style={styles.note}>O fator observado compara os kWh medidos com a variação de carga estimada pela capacidade nominal. Ao salvar, você poderá confirmar se deseja aplicar o novo fator somente a este veículo. Confira os dados antes de aceitar.</Text>
                <Button title="Salvar calibração" onPress={saveCalibration} />
              </Section>
              {data.history.length === 0 ? (
                <Text style={styles.empty}>Nenhum registro ainda.</Text>
              ) : data.history.map((item) => (
                <View key={item.id} style={styles.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.type === "estimate" ? "Estimativa" : "Calibração"} · {item.station}</Text>
                    <Text style={styles.muted}>{item.vehicle} · {new Date(item.date).toLocaleDateString("pt-BR")}</Text>
                    {item.type === "estimate" ? (
                      <Text style={styles.muted}>A adicionar: {money(item.topup)} · custo: {money(item.total)}</Text>
                    ) : (
                      <Text style={styles.muted}>{item.kwh} kWh medidos · {money(item.actualValue)} · fator observado {decimal(item.observedFactor, 3)}</Text>
                    )}
                  </View>
                </View>
              ))}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <Modal visible={!!updateInfo} transparent animationType="fade" onRequestClose={() => setUpdateInfo(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.donationModal}>
            <Text style={styles.donationModalTitle}>Nova versão disponível</Text>
            <Text style={styles.infoText}>O Carga Exata {updateInfo?.latestVersion} está disponível.</Text>
            {updateInfo?.releaseNotes ? <Text style={styles.infoText}>{updateInfo.releaseNotes}</Text> : null}
            <Button title={downloadingUpdate ? "Baixando atualização..." : "Baixar e instalar"} onPress={downloadAndInstallUpdate} disabled={downloadingUpdate} />
            <TouchableOpacity style={styles.modalDismiss} onPress={() => setUpdateInfo(null)}>
              <Text style={styles.modalDismissText}>Agora não</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={!updateInfo && !!announcementInfo} transparent animationType="fade" onRequestClose={dismissAnnouncement}>
        <View style={styles.modalBackdrop}>
          <View style={styles.donationModal}>
            <Text style={styles.donationModalTitle}>{announcementInfo?.title}</Text>
            <Text style={styles.infoText}>{announcementInfo?.message}</Text>
            <Button title="Entendi" onPress={dismissAnnouncement} />
          </View>
        </View>
      </Modal>
      <Modal
        visible={donationPromptVisible && !updateInfo && !announcementInfo}
        transparent
        animationType="fade"
        onRequestClose={async () => {
          setDonationPromptVisible(false);
          await AsyncStorage.setItem(DONATION_PROMPT_DISMISSED_KEY, "1").catch(() => {});
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.donationModal}>
            <Text style={styles.donationModalTitle}>O Carga Exata tem sido útil?</Text>
            <Text style={styles.infoText}>Se quiser, você pode apoiar o desenvolvimento e a manutenção do projeto com uma contribuição voluntária via Pix.</Text>
            <Button title="Conhecer o Pix" onPress={async () => {
              setDonationPromptVisible(false);
              await AsyncStorage.setItem(DONATION_PROMPT_DISMISSED_KEY, "1").catch(() => {});
              setTab("info");
            }} />
            <TouchableOpacity
              style={styles.modalDismiss}
              onPress={async () => {
                setDonationPromptVisible(false);
                await AsyncStorage.setItem(DONATION_PROMPT_DISMISSED_KEY, "1").catch(() => {});
              }}
            >
              <Text style={styles.modalDismissText}>Talvez depois</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F4F7F8" },
  header: { paddingHorizontal: 20, paddingBottom: 9, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerWide: { paddingHorizontal: 30, paddingTop: 10, paddingBottom: 10 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  supportHeaderButton: { backgroundColor: "#0D9B70", borderRadius: 12, paddingVertical: 9, paddingHorizontal: 11 },
  supportHeaderButtonWide: { paddingVertical: 11, paddingHorizontal: 15, borderRadius: 14 },
  supportHeaderButtonText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  supportHeaderButtonTextWide: { fontSize: 14 },
  brand: { fontSize: 22, fontWeight: "900", letterSpacing: 2, color: "#102A36" },
  brandWide: { fontSize: 26 },
  brandAccent: { color: "#0D9B70" },
  subtitle: { fontSize: 12, color: "#667781", marginTop: 2 },
  subtitleWide: { fontSize: 14 },
  bolt: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#DDF6EC", alignItems: "center", justifyContent: "center" },
  boltWide: { width: 52, height: 52, borderRadius: 16 },
  nav: { flexDirection: "row", paddingHorizontal: 10, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderBottomWidth: 1, borderColor: "#E4EAED" },
  navWide: { paddingHorizontal: 22 },
  navItem: { flex: 1, paddingVertical: 12, alignItems: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
  navItemWide: { paddingVertical: 15 },
  navActive: { borderBottomColor: "#16A477" },
  navText: { fontSize: 12, color: "#75838B", fontWeight: "700" },
  navTextWide: { fontSize: 15 },
  navTextActive: { color: "#087B59" },
  content: { padding: 18, paddingBottom: 40 },
  contentWide: { paddingHorizontal: 28, paddingTop: 18, paddingBottom: 24 },
  pageHeading: { marginBottom: 2 },
  pageTitle: { fontSize: 23, fontWeight: "800", color: "#102A36" },
  pageTitleWide: { fontSize: 27 },
  muted: { fontSize: 13, color: "#6D7C84", marginTop: 4, lineHeight: 19 },
  mutedWide: { fontSize: 15 },
  wideCalculatorLayout: { flexDirection: "row", alignItems: "flex-start", gap: 22, marginTop: 8 },
  calculatorControls: { flex: 1 },
  calculatorControlsWide: { flex: 1.12, minWidth: 0 },
  calculatorResult: { marginTop: 2 },
  calculatorResultWide: { flex: 0.88, minWidth: 0, marginTop: 0 },
  selectorBlock: { marginTop: 13 },
  section: { marginTop: 20 },
  sectionWide: { marginTop: 22 },
  sectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1.1, color: "#7B8990", marginBottom: 10 },
  choice: { paddingVertical: 10, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: "#DCE5E8", backgroundColor: "#FFFFFF", marginRight: 8, maxWidth: 280 },
  choiceLarge: { paddingVertical: 13, paddingHorizontal: 16, maxWidth: 360 },
  choiceSelected: { backgroundColor: "#E0F5ED", borderColor: "#16A477" },
  choiceText: { fontSize: 12, color: "#52636C", fontWeight: "600" },
  choiceTextLarge: { fontSize: 15 },
  choiceTextSelected: { color: "#087B59" },
  card: { backgroundColor: "#FFFFFF", padding: 16, borderRadius: 18, marginTop: 14, borderWidth: 1, borderColor: "#E7ECEE" },
  cardWide: { padding: 20, marginTop: 18 },
  cardTitle: { fontSize: 16, fontWeight: "800", color: "#18313C", marginBottom: 8 },
  cardTitleWide: { fontSize: 19 },
  inputRow: { flexDirection: "row", gap: 12 },
  field: { marginBottom: 12, flex: 1, minWidth: 0 },
  fieldWide: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: "700", color: "#52636C", marginBottom: 6 },
  input: { backgroundColor: "#F5F8F9", borderWidth: 1, borderColor: "#E0E7EA", borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: "#142E39", minHeight: 46 },
  inputWide: { paddingHorizontal: 14, paddingVertical: 13, fontSize: 20, minHeight: 56 },
  hint: { fontSize: 11, color: "#829099", marginTop: 4 },
  note: { fontSize: 11, color: "#75838B", lineHeight: 16, marginTop: 2, marginBottom: 10 },
  infoCard: { backgroundColor: "#FFFFFF", borderRadius: 14, borderWidth: 1, borderColor: "#E5EBED", padding: 14, marginBottom: 10 },
  infoText: { fontSize: 13, color: "#64747C", lineHeight: 20, marginTop: 6 },
  infoFormula: { fontSize: 12, color: "#087B59", fontWeight: "800", marginTop: 9 },
  result: { backgroundColor: "#102F3A", borderRadius: 18, padding: 18, marginTop: 18, marginBottom: 14 },
  resultWide: { padding: 24, marginTop: 18, marginBottom: 14 },
  resultLabel: { fontSize: 11, color: "#B8D0D3", fontWeight: "800", letterSpacing: 1 },
  resultValue: { fontSize: 36, fontWeight: "900", color: "#6CE0B2", marginTop: 7, marginBottom: 14 },
  resultValueWide: { fontSize: 48, marginTop: 10, marginBottom: 18 },
  resultError: { color: "#FFD2C8", fontSize: 13, marginBottom: 12, fontWeight: "700" },
  copyButton: { alignSelf: "flex-start", backgroundColor: "#D9F7EA", borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 12 },
  copyButtonText: { color: "#087B59", fontSize: 13, fontWeight: "800" },
  resultDivider: { height: 1, backgroundColor: "#31515A", marginBottom: 8 },
  resultLine: { flexDirection: "row", justifyContent: "space-between", gap: 12, marginTop: 9 },
  resultSmall: { flex: 1, fontSize: 12, color: "#C4D5D8" },
  resultSmallStrong: { fontSize: 12, color: "#FFFFFF", fontWeight: "700", textAlign: "right" },
  resultFootnote: { fontSize: 10, color: "#AFC5C9", lineHeight: 15, marginTop: 15 },
  button: { backgroundColor: "#0D9B70", paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  buttonText: { fontSize: 14, fontWeight: "800", color: "#FFFFFF" },
  buttonCompact: { paddingVertical: 9, paddingHorizontal: 13 },
  buttonTextCompact: { fontSize: 12 },
  buttonSecondary: { backgroundColor: "#EDF2F4", paddingVertical: 10 },
  buttonSecondaryText: { color: "#52636C" },
  buttonDisabled: { opacity: 0.45 },
  disclaimer: { fontSize: 11, color: "#89969C", lineHeight: 16, marginTop: 12, textAlign: "center" },
  listCard: { backgroundColor: "#FFFFFF", padding: 14, borderRadius: 14, marginTop: 10, flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: "#E5EBED" },
  itemTitle: { fontSize: 14, fontWeight: "800", color: "#1A3540" },
  empty: { textAlign: "center", color: "#829099", padding: 30 },
  pixQr: { width: 220, height: 220, alignSelf: "center", marginVertical: 14, backgroundColor: "#FFFFFF" },
  pixHolder: { color: "#18313C", fontSize: 13, fontWeight: "800", textAlign: "center", marginTop: 4 },
  pixKey: { color: "#087B59", fontSize: 15, fontWeight: "800", textAlign: "center", marginVertical: 8 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(4, 17, 25, 0.62)", justifyContent: "center", alignItems: "center", padding: 24 },
  donationModal: { width: "100%", maxWidth: 420, backgroundColor: "#FFFFFF", borderRadius: 20, padding: 22 },
  donationModalTitle: { fontSize: 20, fontWeight: "900", color: "#102A36", marginBottom: 8 },
  modalDismiss: { paddingVertical: 14, alignItems: "center" },
  modalDismissText: { color: "#667781", fontSize: 13, fontWeight: "700" },
});
