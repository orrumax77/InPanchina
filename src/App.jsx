import React, { useState, useEffect } from 'react';
import Distinta from './components/Distinta';
import Cronometro from './components/Cronometro';
import GestioneEventi from './components/GestioneEventi';
import FeedEventi from './components/FeedEventi';
import RefertoGara from './components/RefertoGara';
import ArchivioReferti from './components/ArchivioReferti';
import AdminPanel from './components/AdminPanel';
import { 
  loginSistema, 
  salvaDistintaSuDb, 
  caricaStatoPartita, 
  syncStatoPartitaSuDb, 
  registraEventoCloud, 
  eliminaEventoCloud, 
  aggiornaGiocatoriCloud,
  salvaRosaBaseSocieta,
  salvaBozzaPartitaSuDb,
  getSocietaById,
  caricaRosaSocieta,
  archiviaPartitaEResettaLive,
  getDurataPartita
} from './services/db';
import { supabase } from './supabaseClient';
import { 
  ArrowLeft, 
  LogIn, 
  FileText, 
  Radio, 
  MapPin, 
  CheckCircle2, 
  UserCircle2, 
  Archive, 
  AlertOctagon, 
  Volume2, 
  ArrowRight 
} from 'lucide-react';

const getCategoriaLND = (stagione, annataStr) => {
  if (!annataStr || isNaN(annataStr)) return annataStr;
  const annoNascita = parseInt(annataStr, 10);
  const annoInizioStagione = parseInt(String(stagione || '').split('/')[0], 10) || new Date().getFullYear();
  const eta = annoInizioStagione - annoNascita;
  const { durataTotale } = getDurataPartita(stagione, annataStr);

  let categoria = `Annata ${annataStr}`;
  if (eta === 20) categoria = `Terza Categoria / Under 21 (${annataStr})`;
  else if (eta === 18) categoria = `Under 19 (${annataStr})`;
  else if (eta === 17) categoria = `Under 18 (${annataStr})`;
  else if (eta === 16) categoria = `Under 17 (${annataStr})`;
  else if (eta === 15) categoria = `Under 16 (${annataStr})`;
  else if (eta === 14) categoria = `Under 15 (${annataStr})`;
  else if (eta === 13) categoria = `Under 14 (${annataStr})`;
  else if (eta <= 12) categoria = `Attività di Base / Esordienti (${annataStr})`;
  return `${categoria} • ${durataTotale}'`;
};

const getStagioneDinamicaCorrente = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  
  if (month >= 7) {
    return `${year}/${year + 1}`;
  } else {
    return `${year - 1}/${year}`;
  }
};

const getListaStagioniDisponibili = () => {
  const now = new Date();
  const year = now.getFullYear();
  const currentMonth = now.getMonth();
  const baseYear = currentMonth >= 7 ? year : year - 1;
  
  return [
    `${baseYear - 2}/${baseYear - 1}`,
    `${baseYear - 1}/${baseYear}`,
    `${baseYear}/${baseYear + 1}`,
    `${baseYear + 1}/${baseYear + 2}`,
    `${baseYear + 2}/${baseYear + 3}`
  ];
};

export default function App() {
  const [faseApp, setFaseApp] = useState('login');
  const [partitaConclusa, setPartitaConclusa] = useState(false);
  
  const [utenteConnesso, setUtenteConnesso] = useState(null);
  const [societaAttiva, setSocietaAttiva] = useState(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  
  const [loginUser, setLoginUser] = useState(() => localStorage.getItem('inpanchina_username') || '');
  const [loginPassword, setLoginPassword] = useState('');
  
  const [stagioneSelezionata, setStagioneSelezionata] = useState(getStagioneDinamicaCorrente);
  const [annataSelezionata, setAnnataSelezionata] = useState(() => {
    const salvata = localStorage.getItem('inpanchina_annata') || '2010';
    const match = salvata.match(/\d{4}/);
    return match ? match[0] : '2010';
  });

  const { durataTotale, durataTempo } = getDurataPartita(stagioneSelezionata, annataSelezionata);
  
  const [loginError, setLoginError] = useState('');

  const [partitaInfo, setPartitaInfo] = useState(null);
  const [rosa, setRosa] = useState([]);
  const [salvataggioInCorso, setSalvataggioInCorso] = useState(false);
  
  const [tempoGara, setTempoGara] = useState(1);
  const [secondiGara, setSecondiGara] = useState(0);
  const [secondiBase, setSecondiBase] = useState(0);
  const [avviatoAlle, setAvviatoAlle] = useState(null);
  const [inEsecuzione, setInEsecuzione] = useState(false);

  const [recuperoPrimoTempo, setRecuperoPrimoTempo] = useState(0);
  const [recuperoSecondoTempo, setRecuperoSecondoTempo] = useState(0);
  const [recupero, setRecupero] = useState(0);

  const [minutoCorrente, setMinutoCorrente] = useState(1);
  const [minutoLabel, setMinutoLabel] = useState("1'");
  const [minutoRecupero, setMinutoRecupero] = useState(0);

  const [golCasa, setGolCasa] = useState(0);
  const [golOspiti, setGolOspiti] = useState(0);

  const [eventi, setEventi] = useState([]);
  const [slotUsati, setSlotUsati] = useState(0);
  const [cambiEffettuati, setCambiEffettuati] = useState(0);

  const [modaleBloccoTempo, setModaleBloccoTempo] = useState(null);

  const [avvisoFineTempo, setAvvisoFineTempo] = useState(false);
  const [countdownFine, setCountdownFine] = useState(30);

  const campionatoPulito = (stagioneSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
  const annataPulita = (annataSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
  const partitaId = societaAttiva ? `${societaAttiva.id}_${campionatoPulito}_${annataPulita}_PARTITA_LIVE` : null;

  useEffect(() => {
    Object.keys(localStorage).forEach(key => {
      if (key !== 'inpanchina_username' && key !== 'inpanchina_annata') {
        localStorage.removeItem(key);
      }
    });
  }, []);

  const avviaSessioneSocieta = async (soc) => {
    setSalvataggioInCorso(true);
    const socFresca = (soc?.id ? await getSocietaById(soc.id) : null) || soc;
    setSocietaAttiva(socFresca);

    const campionatoPulito = (stagioneSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
    const annataPulita = (annataSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
    const idPartita = socFresca ? `${socFresca.id}_${campionatoPulito}_${annataPulita}_PARTITA_LIVE` : null;
    
    let rosaSalvataNelDb = await caricaRosaSocieta(socFresca.id, stagioneSelezionata, annataSelezionata);

    const rosaConvocati = (rosaSalvataNelDb || []).filter(g => g.isConvocato === true);
    setRosa(rosaConvocati);

    const campionatoPulitoStaff = (stagioneSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
    const annataPulitaStaff = (annataSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
    const chiaveStaff = `${campionatoPulitoStaff}_${annataPulitaStaff}`;

    const staffRaw = socFresca.staff_base || {};
    
    let staffBase = {};
    if (staffRaw[chiaveStaff] && typeof staffRaw[chiaveStaff] === 'object') {
      staffBase = staffRaw[chiaveStaff];
    } else {
      const isLegacyFlat = staffRaw.allenatore || staffRaw.dirigente || staffRaw.squadraCasa || staffRaw.dataPartita;
      if (isLegacyFlat && annataPulitaStaff === '2010') {
        staffBase = staffRaw;
      } else {
        staffBase = {};
      }
    }
    
    const allenatoreBase = (staffBase.allenatore || socFresca.allenatore_predefinito || '').toUpperCase();
    const allenatoreSecondaBase = (staffBase.allenatoreSeconda || socFresca.allenatore_seconda_predefinito || '').toUpperCase();
    const dirigenteBase = (staffBase.dirigente || socFresca.dirigente_predefinito || '').toUpperCase();
    const dirigenteUfficialiBase = (staffBase.dirigenteUfficiali || socFresca.dirigente_ufficiali_predefinito || '').toUpperCase();
    const assistenteArbitroBase = (staffBase.assistenteArbitro || socFresca.assistente_arbitro_predefinito || '').toUpperCase();
    const medicoSocialeBase = (staffBase.medicoSociale || socFresca.medico_sociale_predefinito || '').toUpperCase();
    const massaggiatoreBase = (staffBase.massaggiatore || socFresca.massaggiatore_predefinito || '').toUpperCase();
    const preparatoreAtleticoBase = (staffBase.preparatoreAtletico || socFresca.preparatore_atletico_predefinito || '').toUpperCase();
    const preparatorePortieriBase = (staffBase.preparatorePortieri || socFresca.preparatore_portieri_predefinito || '').toUpperCase();
    
    const nomeSocietaUfficiale = (socFresca.nome || '').toUpperCase();
    const squadraOspiteBase = (staffBase.squadraOspite || '').toUpperCase();
    const isNostraCasaBase = staffBase.isNostraCasa ?? true;
    
    const dataPartitaBase = new Date().toLocaleDateString('en-CA');

    const stato = await caricaStatoPartita(idPartita);
    setRosa(rosaSalvataNelDb || []);
    
    const partitaDB = stato?.partita;

    const isLiveInCorso = partitaDB && partitaDB.stato !== 'bozza' && (
      partitaDB.stato === 'in-corso' ||
      partitaDB.in_esecuzione === true || 
      (partitaDB.secondi_gara !== undefined && partitaDB.secondi_gara > 0) || 
      partitaDB.tempo > 1 || 
      (stato.eventi && stato.eventi.length > 0) ||
      partitaDB.slot_usati > 0 ||
      partitaDB.cambi_effettuati > 0 ||
      partitaDB.gol_casa > 0 ||
      partitaDB.gol_ospite > 0
    );

    if (isLiveInCorso) {
      const dbCasa = partitaDB.squadra_casa;
      const nomeCasaValido = (dbCasa && dbCasa !== socFresca.id) ? dbCasa : nomeSocietaUfficiale;

      const pInfo = {
        squadraCasa: nomeCasaValido.toUpperCase(),
        squadraOspite: (partitaDB.squadra_ospite || squadraOspiteBase).toUpperCase(),
        allenatore: (partitaDB.allenatore || allenatoreBase).toUpperCase(),
        allenatoreSeconda: (partitaDB.allenatore_seconda || allenatoreSecondaBase).toUpperCase(),
        dirigente: (partitaDB.dirigente || dirigenteBase).toUpperCase(),
        dirigenteUfficiali: (partitaDB.dirigente_ufficiali || dirigenteUfficialiBase).toUpperCase(),
        assistenteArbitro: (partitaDB.assistente_arbitro || assistenteArbitroBase).toUpperCase(),
        medicoSociale: medicoSocialeBase,
        massaggiatore: massaggiatoreBase,
        preparatoreAtletico: preparatoreAtleticoBase,
        preparatorePortieri: preparatorePortieriBase,
        dataPartita: partitaDB.data_gara || dataPartitaBase,
        isNostraCasa: partitaDB.is_nostra_casa ?? isNostraCasaBase
      };

      setPartitaInfo(pInfo);
      setGolCasa(partitaDB.gol_casa || 0);
      setGolOspiti(partitaDB.gol_ospite || 0);
      const tGara = partitaDB.tempo || 1;
      setTempoGara(tGara);
      
      const inEsec = partitaDB.in_esecuzione || false;
      const secGara = partitaDB.secondi_gara || 0;
      const avvAlle = partitaDB.avviato_alle || null;
      
      setInEsecuzione(inEsec);
      setAvviatoAlle(avvAlle);
      setSecondiBase(secGara);
      
      if (inEsec && avvAlle) {
        const trascorsi = Math.max(0, Math.floor((Date.now() - new Date(avvAlle).getTime()) / 1000));
        setSecondiGara(secGara + trascorsi);
      } else {
        setSecondiGara(secGara);
      }

      const recDb = Number(partitaDB.recupero || 0);
      const rec1Db = partitaDB.recupero_primo_tempo !== undefined
        ? Number(partitaDB.recupero_primo_tempo || 0)
        : (tGara === 1 ? recDb : 0);
      const rec2Db = partitaDB.recupero_secondo_tempo !== undefined
        ? Number(partitaDB.recupero_secondo_tempo || 0)
        : (tGara === 2 ? recDb : 0);

      setRecuperoPrimoTempo(rec1Db);
      setRecuperoSecondoTempo(rec2Db);
      setRecupero(tGara === 1 ? rec1Db : rec2Db);

      const minDb = partitaDB.minuto_corrente || 1;
      setMinutoCorrente(minDb);
      setMinutoLabel(`${minDb}'`);
      setMinutoRecupero(0);

      setSlotUsati(partitaDB.slot_usati || 0);
      setCambiEffettuati(partitaDB.cambi_effettuati || 0);
      setEventi(stato.eventi || []);

      setPartitaInfo(prev => ({ ...(prev || {}), dataPartita: new Date().toLocaleDateString('en-CA') }));
      
      setSalvataggioInCorso(false);
      setFaseApp('partita');
    } else {
      const pInfo = {
        squadraCasa: nomeSocietaUfficiale,
        squadraOspite: (staffBase.squadraOspite || '').toUpperCase(),
        allenatore: allenatoreBase,
        allenatoreSeconda: allenatoreSecondaBase,
        dirigente: dirigenteBase,
        dirigenteUfficiali: dirigenteUfficialiBase,
        assistenteArbitro: assistenteArbitroBase,
        medicoSociale: medicoSocialeBase,
        massaggiatore: massaggiatoreBase,
        preparatoreAtletico: preparatoreAtleticoBase,
        preparatorePortieri: preparatorePortieriBase,
        dataPartita: dataPartitaBase,
        isNostraCasa: isNostraCasaBase
      };

      setPartitaInfo(pInfo);
      setGolCasa(0);
      setGolOspiti(0);
      setTempoGara(1);
      setSecondiGara(0);
      setSecondiBase(0);
      setAvviatoAlle(null);
      setInEsecuzione(false);
      setRecuperoPrimoTempo(0);
      setRecuperoSecondoTempo(0);
      setRecupero(0);
      setMinutoCorrente(1);
      setMinutoLabel("1'");
      setMinutoRecupero(0);
      setSlotUsati(0);
      setCambiEffettuati(0);
      setEventi([]);

      setPartitaInfo(prev => ({ ...(prev || {}), dataPartita: new Date().toLocaleDateString('en-CA') }));
      
      setSalvataggioInCorso(false);
      setFaseApp('distinta');
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setSalvataggioInCorso(true);

    const utenteDigitato = loginUser.trim();
    const passwordDigitata = loginPassword.trim();

    localStorage.setItem('inpanchina_username', utenteDigitato);
    localStorage.setItem('inpanchina_annata', annataSelezionata.trim());

    const res = await loginSistema(utenteDigitato, passwordDigitata, stagioneSelezionata, annataSelezionata);
    setSalvataggioInCorso(false);

    if (res.success) {
      if (res.isAdmin) {
        setIsSuperAdmin(true);
        setUtenteConnesso(res.utente);
        setFaseApp('admin');
      } else {
        setIsSuperAdmin(false);
        setUtenteConnesso(res.utente);
        await avviaSessioneSocieta(res.societa);
      }
    } else {
      setLoginError(res.messaggio);
    }
  };

  const handleAdminEntraInSquadra = async (soc) => {
    await avviaSessioneSocieta(soc);
  };

  const syncStatoLive = async (datiExtra = {}) => {
    const adessoISO = inEsecuzione ? new Date().toISOString() : avviatoAlle;
    
    if (inEsecuzione) {
      setAvviatoAlle(adessoISO);
      setSecondiBase(secondiGara);
    }

    await syncStatoPartitaSuDb(partitaId, {
      golCasa,
      golOspiti,
      tempoGara,
      secondiGara,
      inEsecuzione,
      avviatoAlle: adessoISO,
      recupero,
      recuperoPrimoTempo,
      recuperoSecondoTempo,
      minutoCorrente,
      slotUsati,
      cambiEffettuati,
      ...datiExtra
    });
  };

  useEffect(() => {
    let timer;
    if (avvisoFineTempo && countdownFine > 0) {
      timer = setInterval(() => {
        setCountdownFine(prev => prev - 1);
      }, 1000);
    } else if (avvisoFineTempo && countdownFine === 0) {
      handleTerminaLiveEResetta();
    }
    return () => clearInterval(timer);
  }, [avvisoFineTempo, countdownFine]);

  useEffect(() => {
    if (!partitaId) return;

    const channel = supabase
      .channel(`realtime-partita-${partitaId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partite', filter: `id=eq.${partitaId}` }, async (payload) => {
        const p = payload.new;
        if (!p) return;

        const tGara = p.tempo || 1;
        const recDb = Number(p.recupero || 0);
        const rec1Db = p.recupero_primo_tempo !== undefined
          ? Number(p.recupero_primo_tempo || 0)
          : (tGara === 1 ? recDb : undefined);
        const rec2Db = p.recupero_secondo_tempo !== undefined
          ? Number(p.recupero_secondo_tempo || 0)
          : (tGara === 2 ? recDb : undefined);

        setGolCasa(p.gol_casa || 0);
        setGolOspiti(p.gol_ospite || 0);
        setTempoGara(tGara);
        if (rec1Db !== undefined) setRecuperoPrimoTempo(rec1Db);
        if (rec2Db !== undefined) setRecuperoSecondoTempo(rec2Db);
        setRecupero(recDb);
        setMinutoCorrente(p.minuto_corrente || 1);
        setSlotUsati(p.slot_usati || 0);
        setCambiEffettuati(p.cambi_effettuati || 0);

        setInEsecuzione(p.in_esecuzione || false);
        setAvviatoAlle(p.avviato_alle || null);
        setSecondiBase(p.secondi_gara || 0);

        if (p.in_esecuzione && p.avviato_alle) {
          const trascorsi = Math.max(0, Math.floor((Date.now() - new Date(p.avviato_alle).getTime()) / 1000));
          setSecondiGara((p.secondi_gara || 0) + trascorsi);
        } else {
          setSecondiGara(p.secondi_gara || 0);
        }

        if (p) {
          setPartitaInfo(prev => ({
            ...(prev || {}),
            squadraCasa: p.squadra_casa ?? prev?.squadraCasa ?? '',
            squadraOspite: p.squadra_ospite ?? prev?.squadraOspite ?? '',
            allenatore: p.allenatore !== undefined ? p.allenatore : (prev?.allenatore ?? ''),
            allenatoreSeconda: p.allenatore_seconda !== undefined ? p.allenatore_seconda : (prev?.allenatoreSeconda ?? ''),
            dirigente: p.dirigente !== undefined ? p.dirigente : (prev?.dirigente ?? ''),
            dirigenteUfficiali: p.dirigente_ufficiali !== undefined ? p.dirigente_ufficiali : (prev?.dirigenteUfficiali ?? ''),
            assistenteArbitro: p.assistente_arbitro !== undefined ? p.assistente_arbitro : (prev?.assistenteArbitro ?? ''),
            medicoSociale: p.medico_sociale !== undefined ? p.medico_sociale : (prev?.medicoSociale ?? ''),
            massaggiatore: p.massaggiatore !== undefined ? p.massaggiatore : (prev?.massaggiatore ?? ''),
            preparatoreAtletico: p.preparatore_atletico !== undefined ? p.preparatore_atletico : (prev?.preparatoreAtletico ?? ''),
            preparatorePortieri: p.preparatore_portieri !== undefined ? p.preparatore_portieri : (prev?.preparatorePortieri ?? ''),
            dataPartita: p.data_gara || prev?.dataPartita || '',
            isNostraCasa: p.is_nostra_casa ?? (prev?.isNostraCasa ?? true)
          }));
          if (p.stato === 'in-corso') {
            setFaseApp(prevFase => (prevFase === 'distinta' ? 'partita' : prevFase));
          }
        }

        const stato = await caricaStatoPartita(partitaId);
        if (stato && stato.eventi) {
          const eventiAggiornati = stato.eventi;
          setEventi(eventiAggiornati);

          const rosaBaseFresco = await caricaRosaSocieta(societaAttiva?.id, stagioneSelezionata, annataSelezionata);

          if (rosaBaseFresco && rosaBaseFresco.length > 0) {
            setRosa(prevRosa => {
              return rosaBaseFresco.map(gOriginale => {
                let isTit = gOriginale.isTitolare;
                const idG = String(gOriginale.id || '').trim();
                const numG = String(gOriginale.numero || '').trim();
                const nomeG = (gOriginale.nome || '').toUpperCase().trim();
                const regexNum = numG ? new RegExp(`#${numG}\\b`, 'i') : null;
                const regexEsceNum = numG ? new RegExp(`ESCE\\s*#${numG}\\b`, 'i') : null;
                const regexEntraNum = numG ? new RegExp(`ENTRA\\s*#${numG}\\b`, 'i') : null;

                const matchCartellinoGiocatore = (e) => {
                  const idEv = String(e.giocatoreId || e.giocatore_id || '').trim();
                  if (idEv && idG) {
                    return idEv === idG;
                  }
                  const det = (e.dettagli || '').toUpperCase();
                  if (!det) return false;
                  if (regexNum && regexNum.test(det)) return true;
                  if (nomeG && !det.includes('#')) {
                    const nomeEscaped = nomeG.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    const regexNomeFine = new RegExp(`:\\s*${nomeEscaped}\\s*$`, 'i');
                    if (regexNomeFine.test(det)) return true;
                  }
                  return false;
                };

                const eventiInOrdine = [...eventiAggiornati].reverse();
                eventiInOrdine.forEach(e => {
                  if (e.tipo === 'SOSTITUZIONE' && e.dettagli) {
                    const esceIdEv = String(e.esceId || e.esce_id || '').trim();
                    const entraIdEv = String(e.entraId || e.entra_id || '').trim();
                    const detUpper = e.dettagli.toUpperCase();

                    const isMioEsce = (esceIdEv && idG)
                      ? esceIdEv === idG
                      : ((regexEsceNum && regexEsceNum.test(detUpper)) || (nomeG && detUpper.includes(`ESCE ${nomeG}`)));

                    const isMioEntra = (entraIdEv && idG)
                      ? entraIdEv === idG
                      : ((regexEntraNum && regexEntraNum.test(detUpper)) || (nomeG && detUpper.includes(`ENTRA ${nomeG}`)));

                    if (isMioEsce) isTit = false;
                    if (isMioEntra) isTit = true;
                  }
                });

                const ammonizioniNormaliRimaste = eventiAggiornati.filter(e => 
                  e.tipo === 'AMMONIZIONE' && matchCartellinoGiocatore(e)
                ).length;

                const doppieAmmonizioniRimaste = eventiAggiornati.filter(e => 
                  e.tipo === 'ESPULSIONE' && e.dettagli?.toUpperCase().includes('DOPPIA AMMONIZIONE') && matchCartellinoGiocatore(e)
                ).length;

                const espulsioniDiretteRimaste = eventiAggiornati.filter(e => 
                  e.tipo === 'ESPULSIONE' && !e.dettagli?.toUpperCase().includes('DOPPIA AMMONIZIONE') && matchCartellinoGiocatore(e)
                ).length;

                const totaleGialliEffettivi = ammonizioniNormaliRimaste + (doppieAmmonizioniRimaste * 2);
                const ancoraEspulso = totaleGialliEffettivi >= 2 || espulsioniDiretteRimaste > 0;

                return {
                  ...gOriginale,
                  ammonizioni: totaleGialliEffettivi,
                  espulso: ancoraEspulso,
                  isTitolare: ancoraEspulso ? false : isTit
                };
              });
            });
          }
        }
      })
      .on('broadcast', { event: 'RESET_GARA_AUTOMATICO' }, async () => {
        setGolCasa(0);
        setGolOspiti(0);
        setTempoGara(1);
        setSecondiGara(0);
        setSecondiBase(0);
        setAvviatoAlle(null);
        setInEsecuzione(false);
        setRecuperoPrimoTempo(0);
        setRecuperoSecondoTempo(0);
        setRecupero(0);
        setMinutoCorrente(1);
        setMinutoLabel("1'");
        setMinutoRecupero(0);
        setSlotUsati(0);
        setCambiEffettuati(0);
        setEventi([]);
        setPartitaConclusa(false);
        setAvvisoFineTempo(false);

        if (societaAttiva?.id) {
          const rosaCompletaDb = await caricaRosaSocieta(societaAttiva.id, stagioneSelezionata, annataSelezionata);
          if (rosaCompletaDb && rosaCompletaDb.length > 0) {
            setRosa(rosaCompletaDb.map(g => ({ ...g, ammonizioni: 0, espulso: false })));
          } else {
            setRosa(prev => prev.map(g => ({ ...g, ammonizioni: 0, espulso: false })));
          }
        } else {
          setRosa(prev => prev.map(g => ({ ...g, ammonizioni: 0, espulso: false })));
        }

        const campionatoPulitoStaff = (stagioneSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
        const annataPulitaStaff = (annataSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
        const chiaveStaff = `${campionatoPulitoStaff}_${annataPulitaStaff}`;
        const staffRaw = societaAttiva?.staff_base || {};
        const staffSpecificoAnnata = staffRaw[chiaveStaff] || {};

        setPartitaInfo({
          squadraCasa: (societaAttiva?.nome || '').toUpperCase(),
          squadraOspite: '',
          allenatore: (staffSpecificoAnnata.allenatore || societaAttiva?.allenatore_predefinito || '').toUpperCase(),
          allenatoreSeconda: (staffSpecificoAnnata.allenatoreSeconda || societaAttiva?.allenatore_seconda_predefinito || '').toUpperCase(),
          dirigente: (staffSpecificoAnnata.dirigente || societaAttiva?.dirigente_predefinito || '').toUpperCase(),
          dirigenteUfficiali: (staffSpecificoAnnata.dirigenteUfficiali || societaAttiva?.dirigente_ufficiali_predefinito || '').toUpperCase(),
          assistenteArbitro: (staffSpecificoAnnata.assistenteArbitro || societaAttiva?.assistente_arbitro_predefinito || '').toUpperCase(),
          medicoSociale: (staffSpecificoAnnata.medicoSociale || societaAttiva?.medico_sociale_predefinito || '').toUpperCase(),
          massaggiatore: (staffSpecificoAnnata.massaggiatore || societaAttiva?.massaggiatore_predefinito || '').toUpperCase(),
          preparatoreAtletico: (staffSpecificoAnnata.preparatoreAtletico || societaAttiva?.preparatore_atletico_predefinito || '').toUpperCase(),
          preparatorePortieri: (staffSpecificoAnnata.preparatorePortieri || societaAttiva?.preparatore_portieri_predefinito || '').toUpperCase(),
          dataPartita: new Date().toLocaleDateString('en-CA'),
          isNostraCasa: true
        });

        setFaseApp('distinta');
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [partitaId, societaAttiva?.id, stagioneSelezionata, annataSelezionata]);
  
  const avviaTimer = () => {
    const adessoISO = new Date().toISOString();
    setInEsecuzione(true);
    setAvviatoAlle(adessoISO);
    setSecondiBase(secondiGara);

    syncStatoPartitaSuDb(partitaId, {
      golCasa,
      golOspiti,
      tempoGara,
      secondiGara,
      inEsecuzione: true,
      avviatoAlle: adessoISO,
      recupero,
      recuperoPrimoTempo,
      recuperoSecondoTempo,
      minutoCorrente,
      slotUsati,
      cambiEffettuati
    });
  };

  const mettiInPausaTimer = (secondiFinali = secondiGara) => {
    setInEsecuzione(false);
    setAvviatoAlle(null);
    setSecondiBase(secondiFinali);
    setSecondiGara(secondiFinali);

    syncStatoPartitaSuDb(partitaId, {
      golCasa,
      golOspiti,
      tempoGara,
      secondiGara: secondiFinali,
      inEsecuzione: false,
      avviatoAlle: null,
      recupero,
      recuperoPrimoTempo,
      recuperoSecondoTempo,
      minutoCorrente,
      slotUsati,
      cambiEffettuati
    });
  };

  const gestisciAvanzamentoTempo = (secondiDelta, nuovoTotale) => {
    const limiteMax = durataTempo * 60 + (recupero * 60);
    const secondiFinali = Math.min(limiteMax, nuovoTotale);

    setSecondiGara(secondiFinali);

    if (inEsecuzione) {
      const adessoISO = new Date().toISOString();
      setAvviatoAlle(adessoISO);
      setSecondiBase(secondiFinali);

      syncStatoPartitaSuDb(partitaId, {
        golCasa,
        golOspiti,
        tempoGara,
        secondiGara: secondiFinali,
        inEsecuzione: true,
        avviatoAlle: adessoISO,
        recupero,
        recuperoPrimoTempo,
        recuperoSecondoTempo,
        minutoCorrente,
        slotUsati,
        cambiEffettuati
      });
    } else {
      setSecondiBase(secondiFinali);
      syncStatoPartitaSuDb(partitaId, {
        golCasa,
        golOspiti,
        tempoGara,
        secondiGara: secondiFinali,
        inEsecuzione: false,
        avviatoAlle: null,
        recupero,
        recuperoPrimoTempo,
        recuperoSecondoTempo,
        minutoCorrente,
        slotUsati,
        cambiEffettuati
      });
    }
  };

  const incrementaRecuperoCorrente = async () => {
    if (tempoGara === 1) {
      const nuovo1T = (Number(recuperoPrimoTempo) || 0) + 1;
      setRecuperoPrimoTempo(nuovo1T);
      setRecupero(nuovo1T);
      await syncStatoLive({
        recupero: nuovo1T,
        recuperoPrimoTempo: nuovo1T,
        recuperoSecondoTempo
      });
    } else {
      const nuovo2T = (Number(recuperoSecondoTempo) || 0) + 1;
      setRecuperoSecondoTempo(nuovo2T);
      setRecupero(nuovo2T);
      await syncStatoLive({
        recupero: nuovo2T,
        recuperoPrimoTempo,
        recuperoSecondoTempo: nuovo2T
      });
    }
  };
  
  const cambiaFaseGara = (nuovoTempo) => {
    setModaleBloccoTempo(null);

    if (nuovoTempo === 2) {
      const minInizio2T = durataTempo + (Number(recuperoPrimoTempo) || 0) + 1;
      setInEsecuzione(false);
      setAvviatoAlle(null);
      setTempoGara(2);
      setSecondiGara(0);
      setSecondiBase(0);
      setRecuperoSecondoTempo(0);
      setRecupero(0);
      setMinutoCorrente(minInizio2T);
      setMinutoLabel(`${minInizio2T}'`);
      setMinutoRecupero(0);

      syncStatoPartitaSuDb(partitaId, {
        golCasa,
        golOspiti,
        tempoGara: 2,
        secondiGara: 0,
        inEsecuzione: false,
        avviatoAlle: null,
        recupero: 0,
        recuperoPrimoTempo,
        recuperoSecondoTempo: 0,
        minutoCorrente: minInizio2T,
        slotUsati,
        cambiEffettuati
      });

      alert("Fine 1° Tempo! Il cronometro del 2° Tempo è azzerato a 00:00 e sincronizzato.");
    } else if (nuovoTempo === 'fine') {
      mettiInPausaTimer();
      handleTerminaLiveEResetta();
    }
  };

  const handleAggiornaRosaInDistinta = async (nuovaRosa) => {
    setRosa(nuovaRosa);
    if (societaAttiva?.id) {
      await salvaRosaBaseSocieta(
        societaAttiva.id, 
        nuovaRosa, 
        undefined, 
        stagioneSelezionata, 
        annataSelezionata
      );
    }
  };
  
  const handleConfermaDistinta = async ({ partitaInfo: pInfo, giocatori }) => {
    setSalvataggioInCorso(true);
    setPartitaInfo(pInfo);
    setPartitaConclusa(false);

    const giocatoriConvocati = giocatori.filter(g => g.isConvocato === true);

    await salvaRosaBaseSocieta(societaAttiva.id, giocatori, undefined, stagioneSelezionata, annataSelezionata);
    await salvaBozzaPartitaSuDb(societaAttiva.id, partitaId, pInfo, stagioneSelezionata, annataSelezionata);
    await salvaDistintaSuDb(societaAttiva.id, partitaId, pInfo, giocatoriConvocati, stagioneSelezionata, annataSelezionata);

    setRosa(giocatori);

    setSalvataggioInCorso(false);
    setFaseApp('partita');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  
  const handleGolSegnato = async (isNostraSquadra) => {
    const laNostraSquadraGiocaInCasa = partitaInfo?.isNostraCasa ?? true;
    const golVaACasa = isNostraSquadra ? laNostraSquadraGiocaInCasa : !laNostraSquadraGiocaInCasa;

    const nuevoCasa = golVaACasa ? golCasa + 1 : golCasa;
    const nuevoOspiti = !golVaACasa ? golOspiti + 1 : golOspiti;

    setGolCasa(nuevoCasa);
    setGolOspiti(nuevoOspiti);

    await syncStatoLive({
      golCasa: nuevoCasa,
      golOspiti: nuevoOspiti
    });
  };

  const handleNuovoEvento = async (evento) => {
    setEventi(prev => [evento, ...prev]);
    await registraEventoCloud(partitaId, evento, stagioneSelezionata, annataSelezionata);
  };

  const handleAggiornaCambiSlot = async (nuoviCambi, nuevosSlot) => {
    setCambiEffettuati(nuoviCambi);
    setSlotUsati(nuevosSlot);

    await syncStatoLive({
      slotUsati: nuevosSlot,
      cambiEffettuati: nuoviCambi
    });
  };

  const eliminaEvento = async (id) => {
    const eventoDaEliminare = eventi.find(e => e.id === id);
    if (!eventoDaEliminare) return;

    const eventiRimasti = eventi.filter(e => e.id !== id);

    if (eventoDaEliminare.tipo === 'GOL') {
      const laNostraSquadraGiocaInCasa = partitaInfo?.isNostraCasa ?? true;
      const isGolNostro = eventoDaEliminare.squadra === 'NOSTRA' || (!eventoDaEliminare.squadra && !eventoDaEliminare.dettagli?.toLowerCase().includes('avversar'));
      const stornareCasa = isGolNostro ? laNostraSquadraGiocaInCasa : !laNostraSquadraGiocaInCasa;

      const nuovoCasa = stornareCasa ? Math.max(0, golCasa - 1) : golCasa;
      const nuovoOspiti = !stornareCasa ? Math.max(0, golOspiti - 1) : golOspiti;

      setGolCasa(nuovoCasa);
      setGolOspiti(nuovoOspiti);

      await syncStatoLive({
        golCasa: nuovoCasa,
        golOspiti: nuovoOspiti
      });
    }

    if (eventoDaEliminare.tipo === 'SOSTITUZIONE') {
      const cambiRimanentiTotali = eventiRimasti.filter(e => e.tipo === 'SOSTITUZIONE').length;
      
      const slotAttiviUnici = new Set();
      eventiRimasti.forEach(e => {
        if (e.tipo === 'SOSTITUZIONE' && e.dettagli) {
          const dettUpper = e.dettagli.toUpperCase();
          if (!dettUpper.includes('INTERVALLO')) {
            const matchSlot = dettUpper.match(/SLOT\s+(\d+)/);
            if (matchSlot) {
              slotAttiviUnici.add(matchSlot[1]);
            } else {
              slotAttiviUnici.add(Math.random()); 
            }
          }
        }
      });

      const nuoviCambi = cambiRimanentiTotali;
      const nuoviSlot = Math.min(3, slotAttiviUnici.size);

      setCambiEffettuati(nuoviCambi);
      setSlotUsati(nuoviSlot);

      let idEsce = eventoDaEliminare.esceId || eventoDaEliminare.esce_id;
      let idEntra = eventoDaEliminare.entraId || eventoDaEliminare.entra_id;

      if ((!idEsce || !idEntra) && eventoDaEliminare.dettagli) {
        const detUpper = eventoDaEliminare.dettagli.toUpperCase();
        const candidatoEsce = rosa.find(g => {
          const numG = String(g.numero || '').trim();
          const nomeG = (g.nome || '').toUpperCase().trim();
          return (numG && new RegExp(`ESCE\\s*#${numG}\\b`, 'i').test(detUpper)) || (nomeG && detUpper.includes(`ESCE ${nomeG}`));
        });
        const candidatoEntra = rosa.find(g => {
          const numG = String(g.numero || '').trim();
          const nomeG = (g.nome || '').toUpperCase().trim();
          return (numG && new RegExp(`ENTRA\\s*#${numG}\\b`, 'i').test(detUpper)) || (nomeG && detUpper.includes(`ENTRA ${nomeG}`));
        });
        if (candidatoEsce) idEsce = candidatoEsce.id;
        if (candidatoEntra) idEntra = candidatoEntra.id;
      }

      const rosaAggiornataPerCambio = rosa.map(g => {
        if (String(g.id) === String(idEsce)) return { ...g, isTitolare: true };
        if (String(g.id) === String(idEntra)) return { ...g, isTitolare: false };
        return g;
      });

      setRosa(rosaAggiornataPerCambio);
      await aggiornaGiocatoriCloud(partitaId, societaAttiva.id, rosaAggiornataPerCambio, stagioneSelezionata, annataSelezionata);
      
      await syncStatoLive({
        slotUsati: nuoviSlot,
        cambiEffettuati: nuoviCambi
      });

      await eliminaEventoCloud(id, partitaId);
      setEventi(eventiRimasti);
      return;
    }

    if (eventoDaEliminare.tipo === 'AMMONIZIONE' || eventoDaEliminare.tipo === 'ESPULSIONE') {
      const matchCartellinoConGiocatore = (ev, g) => {
        const idG = String(g.id || '').trim();
        const idEv = String(ev.giocatoreId || ev.giocatore_id || '').trim();
        if (idEv && idG) {
          return idEv === idG;
        }
        const det = (ev.dettagli || '').toUpperCase();
        if (!det) return false;
        const numG = String(g.numero || '').trim();
        if (numG && new RegExp(`#${numG}\\b`, 'i').test(det)) return true;
        const nomeG = (g.nome || '').toUpperCase().trim();
        if (nomeG && !det.includes('#')) {
          const nomeEscaped = nomeG.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regexNomeFine = new RegExp(`:\\s*${nomeEscaped}\\s*$`, 'i');
          if (regexNomeFine.test(det)) return true;
        }
        return false;
      };

      const giocatoreCoinvolto = rosa.find(g => matchCartellinoConGiocatore(eventoDaEliminare, g));

      if (giocatoreCoinvolto) {
        const rosaAggiornataPerCartellini = rosa.map(g => {
          if (String(g.id) === String(giocatoreCoinvolto.id)) {
            const ammonizioniNormaliRimaste = eventiRimasti.filter(e => 
              e.tipo === 'AMMONIZIONE' && matchCartellinoConGiocatore(e, g)
            ).length;

            const doppieAmmonizioniRimaste = eventiRimasti.filter(e => 
              e.tipo === 'ESPULSIONE' && e.dettagli?.toUpperCase().includes('DOPPIA AMMONIZIONE') && matchCartellinoConGiocatore(e, g)
            ).length;

            const espulsioniDiretteRimaste = eventiRimasti.filter(e => 
              e.tipo === 'ESPULSIONE' && !e.dettagli?.toUpperCase().includes('DOPPIA AMMONIZIONE') && matchCartellinoConGiocatore(e, g)
            ).length;

            const totaleGialliEffettivi = ammonizioniNormaliRimaste + (doppieAmmonizioniRimaste * 2);
            const ancoraEspulso = totaleGialliEffettivi >= 2 || espulsioniDiretteRimaste > 0;

            return {
              ...g,
              ammonizioni: totaleGialliEffettivi,
              espulso: ancoraEspulso,
              isTitolare: !ancoraEspulso ? true : g.isTitolare
            };
          }
          return g;
        });

        setRosa(rosaAggiornataPerCartellini);
        await aggiornaGiocatoriCloud(partitaId, societaAttiva.id, rosaAggiornataPerCartellini, stagioneSelezionata, annataSelezionata);
      }
    }
      
    await eliminaEventoCloud(id, partitaId);
    setEventi(eventiRimasti);
  };
  
  const handleAggiornaRosa = async (nuovaRosa) => {
    setRosa(prevRosa => {
      const mappaAggiornati = new Map(nuovaRosa.map(g => [String(g.id), g]));
      return prevRosa.map(g => mappaAggiornati.get(String(g.id)) || g);
    });
    await aggiornaGiocatoriCloud(partitaId, societaAttiva.id, nuovaRosa, stagioneSelezionata, annataSelezionata);
  };

  const handleTerminaLiveEResetta = async (giocatoriConMinuti) => {
    setAvvisoFineTempo(false);
    setSalvataggioInCorso(true);

    const giocatoriBase = (giocatoriConMinuti && giocatoriConMinuti.length > 0) 
      ? giocatoriConMinuti 
      : rosa;

    const giocatoriDaArchiviare = giocatoriBase.filter(g => g.isConvocato === true);
    
    const res = await archiviaPartitaEResettaLive(
      societaAttiva.id,
      partitaId,
      partitaInfo,
      {
        golCasa,
        golOspiti,
        minutoCorrente,
        recuperoPrimoTempo,
        recuperoSecondoTempo
      },
      eventi,
      giocatoriDaArchiviare,
      stagioneSelezionata,
      annataSelezionata
    );

    setSalvataggioInCorso(false);

    if (res.success) {
      await supabase.channel(`realtime-partita-${partitaId}`).send({
        type: 'broadcast',
        event: 'RESET_GARA_AUTOMATICO',
        payload: { timestamp: Date.now() }
      });

      setGolCasa(0);
      setGolOspiti(0);
      setTempoGara(1);
      setSecondiGara(0);
      setSecondiBase(0);
      setAvviatoAlle(null);
      setInEsecuzione(false);
      setRecuperoPrimoTempo(0);
      setRecuperoSecondoTempo(0);
      setRecupero(0);
      setMinutoCorrente(1);
      setMinutoLabel("1'");
      setMinutoRecupero(0);
      setSlotUsati(0);
      setCambiEffettuati(0);
      setEventi([]);
      setPartitaConclusa(false);

      if (societaAttiva?.id) {
        const rosaCompletaDb = await caricaRosaSocieta(societaAttiva.id, stagioneSelezionata, annataSelezionata);
        if (rosaCompletaDb && rosaCompletaDb.length > 0) {
          setRosa(rosaCompletaDb.map(g => ({ ...g, ammonizioni: 0, espulso: false })));
        } else {
          setRosa(prev => prev.map(g => ({ ...g, ammonizioni: 0, espulso: false })));
        }
      } else {
        setRosa(prev => prev.map(g => ({ ...g, ammonizioni: 0, espulso: false })));
      }

      const campionatoPulitoStaff = (stagioneSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
      const annataPulitaStaff = (annataSelezionata || '').replace(/[^a-zA-Z0-9]/g, '_');
      const chiaveStaff = `${campionatoPulitoStaff}_${annataPulitaStaff}`;
      const staffRaw = societaAttiva?.staff_base || {};
      const staffSpecificoAnnata = staffRaw[chiaveStaff] || {};

      setPartitaInfo({
        squadraCasa: (societaAttiva?.nome || '').toUpperCase(),
        squadraOspite: '',
        allenatore: (staffSpecificoAnnata.allenatore || societaAttiva?.allenatore_predefinito || '').toUpperCase(),
        allenatoreSeconda: (staffSpecificoAnnata.allenatoreSeconda || societaAttiva?.allenatore_seconda_predefinito || '').toUpperCase(),
        dirigente: (staffSpecificoAnnata.dirigente || societaAttiva?.dirigente_predefinito || '').toUpperCase(),
        dirigenteUfficiali: (staffSpecificoAnnata.dirigenteUfficiali || societaAttiva?.dirigente_ufficiali_predefinito || '').toUpperCase(),
        assistenteArbitro: (staffSpecificoAnnata.assistenteArbitro || societaAttiva?.assistente_arbitro_predefinito || '').toUpperCase(),
        medicoSociale: (staffSpecificoAnnata.medicoSociale || societaAttiva?.medico_sociale_predefinito || '').toUpperCase(),
        massaggiatore: (staffSpecificoAnnata.massaggiatore || societaAttiva?.massaggiatore_predefinito || '').toUpperCase(),
        preparatoreAtletico: (staffSpecificoAnnata.preparatoreAtletico || societaAttiva?.preparatore_atletico_predefinito || '').toUpperCase(),
        preparatorePortieri: (staffSpecificoAnnata.preparatorePortieri || societaAttiva?.preparatore_portieri_predefinito || '').toUpperCase(),
        dataPartita: new Date().toLocaleDateString('en-CA'),
        isNostraCasa: true
      });

      setFaseApp('distinta');
    } else {
      alert("Errore durante l'archiviazione della partita.");
    }
  };

  const disconnetti = () => {
    setUtenteConnesso(null);
    setSocietaAttiva(null);
    setIsSuperAdmin(false);
    setLoginPassword('');
    setPartitaInfo(null);
    setRosa([]);
    setEventi([]);
    setPartitaConclusa(false);
    setFaseApp('login');
  };

  return (
    <div className="bg-slate-950 min-h-screen text-slate-100 p-3 md:p-6">
      {salvataggioInCorso && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
          <p className="text-emerald-400 font-bold text-lg animate-pulse flex items-center gap-2">
            <CheckCircle2 className="w-6 h-6 animate-spin" /> Connessione Database Cloud...
          </p>
        </div>
      )}

      {avvisoFineTempo && (
        <div className="fixed inset-0 bg-black/90 z-[9999] flex items-center justify-center p-4 animate-in fade-in select-none">
          <div className="bg-slate-900 border-2 border-amber-500 rounded-3xl p-6 md:p-8 max-w-md w-full text-center space-y-6 shadow-2xl shadow-amber-950">
            <div className="w-20 h-20 mx-auto rounded-full bg-amber-500/20 border-2 border-amber-500 flex items-center justify-center text-amber-400 font-mono text-3xl font-black animate-pulse">
              {countdownFine}s
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-white uppercase tracking-tight">Fine Secondo Tempo!</h2>
              <p className="text-xs text-slate-300 leading-relaxed uppercase font-medium">
                Il tempo regolamentare è scaduto. Aggiungi recupero oppure la partita verrà archiviata e resettata automaticamente tra <strong className="text-amber-400 font-mono">{countdownFine} secondi</strong>.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const nuovoRecupero = recupero + 1;
                  const nuovo1T = tempoGara === 1 ? (Number(recuperoPrimoTempo) || 0) + 1 : recuperoPrimoTempo;
                  const nuovo2T = tempoGara === 2 ? (Number(recuperoSecondoTempo) || 0) + 1 : recuperoSecondoTempo;

                  setRecupero(nuovoRecupero);
                  setRecuperoPrimoTempo(nuovo1T);
                  setRecuperoSecondoTempo(nuovo2T);
                  setAvvisoFineTempo(false);

                  const adessoISO = new Date().toISOString();
                  setInEsecuzione(true);
                  setAvviatoAlle(adessoISO);
                  setSecondiBase(secondiGara);

                  await syncStatoPartitaSuDb(partitaId, {
                    golCasa,
                    golOspiti,
                    tempoGara,
                    secondiGara,
                    inEsecuzione: true,
                    avviatoAlle: adessoISO,
                    recupero: nuovoRecupero,
                    recuperoPrimoTempo: nuovo1T,
                    recuperoSecondoTempo: nuovo2T,
                    minutoCorrente,
                    slotUsati,
                    cambiEffettuati
                  });
                }}
                className="py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold uppercase transition cursor-pointer shadow-lg"
              >
                + Aggiungi Recupero
              </button>
              <button
                type="button"
                onClick={() => handleTerminaLiveEResetta()}
                className="py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold uppercase transition cursor-pointer shadow-lg"
              >
                Archivia Subito
              </button>
            </div>
          </div>
        </div>
      )}

      {faseApp === 'login' && (
        <div className="max-w-md mx-auto space-y-6 pt-10">
          <div className="text-center space-y-2">
            <div className="inline-flex p-1.5 rounded-3xl border border-slate-800 bg-slate-900 shadow-xl shadow-slate-950/50 mb-2">
              <img 
                src="/app-icon.png" 
                alt="InPanchina Logo" 
                className="w-20 h-20 rounded-2xl object-cover shadow-inner" 
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>
            <h1 className="text-2xl font-black text-white tracking-tight">InPanchina</h1>
            <p className="text-xs text-slate-400">Accesso Gestione Panchina & Referto</p>
          </div>

          <form onSubmit={handleLogin} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
            {loginError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs rounded-lg font-semibold">
                {loginError}
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase">Campionato / Stagione</label>
              <select
                value={stagioneSelezionata}
                onChange={(e) => setStagioneSelezionata(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-white text-sm mt-1 outline-none focus:border-emerald-500 uppercase font-bold cursor-pointer"
                required
              >
                {getListaStagioniDisponibili().map((stagione) => {
                  return (
                    <option key={stagione} value={stagione} className="bg-slate-900 text-white">
                      {stagione}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase flex justify-between items-center">
                <span>Annata Squadra</span>
                <span className="text-emerald-400 lowercase font-mono tracking-normal">{getCategoriaLND(stagioneSelezionata, annataSelezionata)}</span>
              </label>
              <select
                value={annataSelezionata}
                onChange={(e) => setAnnataSelezionata(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-white text-sm mt-1 outline-none focus:border-emerald-500 uppercase font-bold cursor-pointer"
                required
              >
                {(() => {
                  const annoBase = parseInt(stagioneSelezionata.split('/')[0], 10);
                  const annateComuni = [
                    annoBase - 20,
                    annoBase - 18,
                    annoBase - 17,
                    annoBase - 16,
                    annoBase - 15,
                    annoBase - 14,
                    annoBase - 13
                  ];
                  return annateComuni.map(anno => (
                    <option key={anno} value={String(anno)} className="bg-slate-900 text-white">
                      {getCategoriaLND(stagioneSelezionata, String(anno))}
                    </option>
                  ));
                })()}
              </select>
            </div>
            
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase">Username</label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                placeholder="Nome utente"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-white text-sm mt-1 outline-none focus:border-emerald-500 font-medium normal-case"
                required
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                placeholder="••••••••"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-white text-sm mt-1 outline-none focus:border-emerald-500 font-mono normal-case"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition text-sm shadow-lg shadow-emerald-950 uppercase cursor-pointer"
            >
              <LogIn className="w-4 h-4" /> Accedi
            </button>
          </form>
        </div>
      )}

      {faseApp === 'admin' && (
        <AdminPanel
          onEsci={disconnetti}
          onSelezionaSquadraDaAdmin={handleAdminEntraInSquadra}
          stagioneCorrente={getStagioneDinamicaCorrente()}
          listaStagioni={getListaStagioniDisponibili()}
        />
      )}

      {faseApp === 'distinta' && (
        <div className="space-y-4">
          <div className="max-w-4xl mx-auto flex flex-wrap justify-between items-center bg-slate-900 border border-slate-800 p-3.5 rounded-xl gap-3 shadow-lg">
            <div className="flex items-center gap-3">
              {societaAttiva?.logo_url && (
                <img src={societaAttiva.logo_url} alt="Logo" className="w-10 h-10 rounded-full object-cover border-2 border-emerald-500 bg-slate-900" />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-white uppercase">{societaAttiva?.nome}</span>
                  <span className="bg-emerald-500 text-slate-950 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider shadow">
                    {getCategoriaLND(stagioneSelezionata, annataSelezionata)}
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 flex items-center gap-1 uppercase mt-0.5">
                  <MapPin className="w-3 h-3 text-emerald-400" /> {societaAttiva?.indirizzo_campo || 'Campo non specificato'} • {stagioneSelezionata}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setFaseApp('archivio')}
                className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600 border border-blue-500/30 text-blue-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                title="Visualizza tutti i referti passati"
              >
                <Archive className="w-3.5 h-3.5" /> Archivio Referti
              </button>

              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl">
                <UserCircle2 className="w-4 h-4 text-emerald-400" />
                <div className="text-left">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block leading-none">
                    {isSuperAdmin ? 'SuperAdmin' : 'Utente Connesso'}
                  </span>
                  <span className="text-xs font-bold text-white font-mono leading-tight normal-case">
                    {utenteConnesso?.username || loginUser}
                  </span>
                </div>
              </div>

              {isSuperAdmin && (
                <button
                  onClick={() => setFaseApp('admin')}
                  className="text-xs text-blue-400 hover:underline uppercase font-semibold cursor-pointer"
                >
                  Admin
                </button>
              )}
              <button
                onClick={disconnetti}
                className="text-xs text-rose-400 hover:underline uppercase font-semibold cursor-pointer"
              >
                Esci
              </button>
            </div>
          </div>

          <Distinta
            onConfermaDistinta={handleConfermaDistinta}
            onAggiornaRosa={handleAggiornaRosaInDistinta}
            societa={societaAttiva}
            partitaIniziale={partitaInfo}
            rosaIniziale={rosa}
            campionato={stagioneSelezionata}  
            annata={annataSelezionata}        
          />
        </div>
      )}

      {faseApp === 'partita' && (
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            {(!inEsecuzione && secondiGara === 0 && eventi.length === 0) ? (
              <button
                onClick={() => setFaseApp('distinta')}
                className="text-xs uppercase font-bold text-slate-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Distinta
              </button>
            ) : <div />}
             
            <div className="flex items-center gap-2">
              <span className="bg-emerald-500 text-slate-950 px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider shadow">
                {getCategoriaLND(stagioneSelezionata, annataSelezionata)} ({stagioneSelezionata})
              </span>

              {partitaConclusa && (
                <>
                  <button
                    type="button"
                    onClick={() => setFaseApp('archivio')}
                    className="bg-slate-900 hover:bg-slate-800 text-blue-400 border border-slate-800 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                    title="Vedi referti archiviati"
                  >
                    <Archive className="w-3.5 h-3.5" /> Archivio
                  </button>

                  <button
                    onClick={() => setFaseApp('referto')}
                    className="px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 uppercase transition cursor-pointer bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700"
                  >
                    <FileText className="w-3.5 h-3.5" /> Referto
                  </button>
                </>
              )}

              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1 uppercase">
                <Radio className="w-3 h-3 animate-pulse text-emerald-400" /> Live
              </span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex items-center justify-between text-center relative">
          <div className="flex-1 min-w-0 px-1">
            <h3 className="font-bold text-xs sm:text-sm md:text-base text-slate-200 uppercase break-words leading-tight line-clamp-2 min-h-[2rem] flex items-center justify-center">
              {partitaInfo?.squadraCasa || 'CASA'}
            </h3>
            <div className="text-3xl sm:text-4xl md:text-5xl font-black text-white mt-1">{golCasa}</div>
          </div>

          <div className="px-2 flex flex-col items-center justify-center">
            <span className="text-slate-500 font-black text-xs sm:text-sm tracking-widest">VS</span>
          </div>

          <div className="flex-1 min-w-0 px-1">
            <h3 className="font-bold text-xs sm:text-sm md:text-base text-slate-200 uppercase break-words leading-tight line-clamp-2 min-h-[2rem] flex items-center justify-center">
              {partitaInfo?.squadraOspite || 'OSPITE'}
            </h3>
            <div className="text-3xl sm:text-4xl md:text-5xl font-black text-white mt-1">{golOspiti}</div>
          </div>
        </div>

        <Cronometro
          tempo={tempoGara}
          secondi={secondiGara}
          setSecondi={setSecondiGara}
          inEsecuzione={inEsecuzione}
          avviatoAlle={avviatoAlle}
          secondiBase={secondiBase}
          durataTempo={durataTempo}  
          durataTotale={durataTotale}
          onAvvia={avviaTimer}
          onPausa={mettiInPausaTimer}
          onAvanzaTempo={gestisciAvanzamentoTempo}
          onFinePrimoTempo={() => cambiaFaseGara(2)}
          onFinePartita={() => cambiaFaseGara('fine')}
          recupero={recupero}
          recuperoPrimoTempo={recuperoPrimoTempo}
          onAggiungiRecupero={incrementaRecuperoCorrente}
          setRecupero={(valOrFn) => {
            const nuovoRec = typeof valOrFn === 'function' ? valOrFn(recupero) : valOrFn;
            setRecupero(nuovoRec);
            if (tempoGara === 1) {
              setRecuperoPrimoTempo(nuovoRec);
              syncStatoLive({ recupero: nuovoRec, recuperoPrimoTempo: nuovoRec });
            } else {
              setRecuperoSecondoTempo(nuovoRec);
              syncStatoLive({ recupero: nuovoRec, recuperoSecondoTempo: nuovoRec });
            }
          }}
          onTick={(min, info) => {
            setMinutoCorrente(min);
            setMinutoLabel(info?.minutoLabel || `${min}'`);
            setMinutoRecupero(info?.minutoRecupero || 0);
          }}
          onTriggerScadenzaTempo={(t) => {
            if (t === 2) {
              setAvvisoFineTempo(true);
              setCountdownFine(30);
            }
          }}
        />

        <GestioneEventi
          societaId={societaAttiva?.id}
          campionato={stagioneSelezionata}
          annata={annataSelezionata}
          partitaId={partitaId}
          giocatori={rosa.filter(g => g.isConvocato)}
          setGiocatori={handleAggiornaRosa}
          eventi={eventi}
          setEventi={setEventi}
          onNuovoEvento={handleNuovoEvento}
          minutoCorrente={minutoCorrente}
          minutoLabel={minutoLabel}
          minutoRecupero={minutoRecupero}
          tempoGara={tempoGara}
          secondiGara={secondiGara}
          slotUsati={slotUsati}
          setSlotUsati={setSlotUsati}
          cambiEffettuati={cambiEffettuati}
          setCambiEffettuati={setCambiEffettuati}
          onAggiornaCambiSlot={handleAggiornaCambiSlot}
          onGolSegnato={handleGolSegnato}
          inEsecuzione={inEsecuzione}
          durataTempo={durataTempo}
        />

        <FeedEventi eventi={eventi} onEliminaEvento={eliminaEvento} />
          
      </div>
      )}

      {faseApp === 'referto' && (
        <RefertoGara
          partitaInfo={partitaInfo}
          societaNome={societaAttiva?.nome}
          golCasa={golCasa}
          golOspiti={golOspiti}
          eventi={eventi}
          giocatori={rosa.filter(g => g.isConvocato)}
          minutoCorrente={minutoCorrente}
          tempoGara={tempoGara}
          campionato={stagioneSelezionata}
          annata={annataSelezionata}
          onChiudi={() => setFaseApp('partita')}
          onTerminaEResetta={handleTerminaLiveEResetta}
        />
      )}

      {faseApp === 'archivio' && (
        <ArchivioReferti
          societa={societaAttiva}
          campionato={stagioneSelezionata}
          annata={annataSelezionata}
          onTornaIndietro={() => setFaseApp('distinta')}
        />
      )}

      {modaleBloccoTempo && (
        <div className="fixed inset-0 bg-black/95 backdrop-blur-md flex items-center justify-center p-4 z-[9999] select-none">
          <div className="bg-slate-900 border-2 border-rose-500 rounded-3xl p-6 md:p-8 max-w-md w-full text-center space-y-6 shadow-2xl shadow-rose-950">
            <div className="w-20 h-20 mx-auto rounded-full bg-rose-500/20 border-2 border-rose-500 flex items-center justify-center text-rose-400 animate-pulse">
              <AlertOctagon className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold font-mono text-rose-400 bg-rose-950/60 border border-rose-500/40 px-3 py-1 rounded-full uppercase inline-flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" /> 
                {modaleBloccoTempo === 'primo_tempo' ? 'Duplice Fischio' : 'Triplice Fischio Finale'}
              </span>

              <h2 className="text-2xl font-black text-white uppercase tracking-tight">
                {modaleBloccoTempo === 'primo_tempo' ? 'Fine 1° Tempo!' : 'Partita Terminata!'}
              </h2>

              <p className="text-xs text-slate-300 leading-relaxed uppercase font-medium">
                {modaleBloccoTempo === 'primo_tempo' ? (
                  <>Il tempo regolamentare della prima frazione è scaduto. Passa al 2° tempo per azzerare il cronometro a 00:00 o aggiungi eventuale recupero.</>
                ) : (
                  <>
                    Il tempo regolamentare è concluso. Clicca sotto per archiviare immediatamente la gara e ripulire la sessione live per la prossima partita!
                  </>
                )}
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={() => cambiaFaseGara(modaleBloccoTempo === 'primo_tempo' ? 2 : 'fine')}
                className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-rose-950 transition active:scale-95 cursor-pointer"
              >
                {modaleBloccoTempo === 'primo_tempo' ? 'Azzera e Passa al 2° Tempo' : 'Termina Live e Archivia Subito'}
                <ArrowRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  incrementaRecuperoCorrente();
                  setModaleBloccoTempo(null);
                }}
                className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-bold text-xs uppercase transition cursor-pointer"
              >
                + Aggiungi 1 Minuto di Recupero Extra
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
