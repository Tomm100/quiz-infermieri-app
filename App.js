import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, ScrollView, Animated, ActivityIndicator, Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import quizData from './assets/quiz_infermieri.json';

const allQuestions = Object.entries(quizData).map(([id, q]) => ({ id, ...q }));

export default function App() {
  const [history, setHistory] = useState({});
  const [dataLoaded, setDataLoaded] = useState(false);
  const [lastExamScore, setLastExamScore] = useState(null);
  
  const [activeTab, setActiveTab] = useState('home'); // 'home', 'quiz', 'exam'
  
  const [started, setStarted] = useState(false);
  const [quizFinished, setQuizFinished] = useState(false);
  
  const [quizMode, setQuizMode] = useState('non_risposte');
  const [quizLength, setQuizLength] = useState(20);
  const [examSimulation, setExamSimulation] = useState(false);
  
  const [quizQueue, setQuizQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  
  const [shuffledOptions, setShuffledOptions] = useState([]);
  const [correctKey, setCorrectKey] = useState(null);
  
  const [selectedOption, setSelectedOption] = useState(null);
  const [score, setScore] = useState(0);
  const [sessionAnswers, setSessionAnswers] = useState([]);
  
  const [timeLeft, setTimeLeft] = useState(0);
  
  const [quitModalVisible, setQuitModalVisible] = useState(false);

  const fadeAnim = useState(new Animated.Value(0))[0];

  useEffect(() => {
    const loadData = async () => {
      try {
        const storedHistory = await AsyncStorage.getItem('@quiz_history');
        if (storedHistory) setHistory(JSON.parse(storedHistory));
        const storedScore = await AsyncStorage.getItem('@quiz_last_exam');
        if (storedScore) setLastExamScore(parseInt(storedScore));
      } catch (e) {
        console.error("Errore nel caricamento", e);
      }
      setDataLoaded(true);
    };
    loadData();
  }, []);

  useEffect(() => {
    let timer;
    if (started && !quizFinished && examSimulation && timeLeft > 0) {
      timer = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            setQuizFinished(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [started, quizFinished, examSimulation, timeLeft]);

  useEffect(() => {
    if (quizFinished && examSimulation && sessionAnswers.length > 0) {
      setLastExamScore(score);
      AsyncStorage.setItem('@quiz_last_exam', score.toString()).catch(e => console.error(e));
    }
  }, [quizFinished]);

  const saveHistory = async (newHistory) => {
    try { await AsyncStorage.setItem('@quiz_history', JSON.stringify(newHistory)); } 
    catch (e) { console.error("Errore salvataggio history", e); }
  };

  const getFilteredQuestions = (modeOverride = null) => {
    let pool = allQuestions;
    const mode = modeOverride || quizMode;

    switch (mode) {
      case 'ripetile': return pool.filter(q => history[q.id] === true);
      case 'non_le_sai': return pool.filter(q => history[q.id] === false);
      case 'non_risposte': return pool.filter(q => history[q.id] === undefined);
      case 'tutte':
      default: return pool;
    }
  };

  const startQuiz = (isExam = false, overrideMode = null, overrideLength = null) => {
    const modeToUse = isExam ? 'tutte' : (overrideMode || quizMode);
    const filteredQuestions = getFilteredQuestions(modeToUse);
    if (filteredQuestions.length === 0) {
      alert("Non ci sono domande disponibili con i filtri attuali!");
      return;
    }

    let queue = [...filteredQuestions].sort(() => Math.random() - 0.5);
    
    if (isExam || examSimulation) {
      queue = queue.slice(0, 33);
      setTimeLeft(1980); // 33 minutes
      setExamSimulation(true);
    } else {
      setExamSimulation(false);
      const lengthToUse = overrideLength || quizLength;
      if (lengthToUse !== 'all') {
        queue = queue.slice(0, lengthToUse);
      }
      if (overrideMode) setQuizMode(overrideMode);
      if (overrideLength) setQuizLength(overrideLength);
    }
    
    setQuizQueue(queue);
    setCurrentIndex(0);
    setScore(0);
    setSessionAnswers([]);
    setStarted(true);
    setQuizFinished(false);
    loadQuestion(queue[0]);
  };

  const loadQuestion = (question) => {
    setCurrentQuestion(question);
    setSelectedOption(null);
    
    const entries = Object.entries(question.opzioni);
    const shuffled = entries.sort(() => Math.random() - 0.5);
    
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const newOptions = [];
    let newCorrect = null;
    
    shuffled.forEach(([oldKey, text], index) => {
      const letter = letters[index];
      newOptions.push({ letter, text });
      if (oldKey === question.risposta_corretta) {
        newCorrect = letter;
      }
    });
    
    setShuffledOptions(newOptions);
    setCorrectKey(newCorrect);
    
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  };

  const handleSelectOption = (letter) => {
    if (selectedOption) return; 
    setSelectedOption(letter);
    
    let isCorrect = false;
    let userSelectedText = 'Saltata';
    
    if (letter !== 'SKIP') {
      isCorrect = letter === correctKey;
      userSelectedText = shuffledOptions.find(o => o.letter === letter)?.text;
      if (isCorrect) setScore(score + 1);
    }
    
    const answerRecord = {
      numero: currentQuestion.numero,
      questionText: currentQuestion.domanda,
      userSelectedText,
      correctText: shuffledOptions.find(o => o.letter === correctKey)?.text,
      isCorrect: isCorrect,
    };
    setSessionAnswers(prev => [...prev, answerRecord]);
    
    if (!examSimulation) {
      const newHistory = { ...history, [currentQuestion.id]: isCorrect };
      setHistory(newHistory);
      saveHistory(newHistory);
    }
  };

  const handleNext = () => {
    const nextIndex = currentIndex + 1;
    if (nextIndex < quizQueue.length) {
      setCurrentIndex(nextIndex);
      loadQuestion(quizQueue[nextIndex]);
    } else {
      setQuizFinished(true);
    }
  };

  const handleQuit = () => {
    setQuitModalVisible(true);
  };

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (!dataLoaded) {
    return (
      <View style={styles.startContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  const renderHome = () => {
    const historyVals = Object.values(history);
    const totalAttempted = historyVals.length;
    const totalCorrect = historyVals.filter(v => v === true).length;
    const accuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
    const totalDB = allQuestions.length;
    const progressPercent = Math.min(100, Math.round((totalAttempted / totalDB) * 100));
    
    return (
      <ScrollView contentContainerStyle={styles.scrollStartContainer} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.heroGlow} />
        <Text style={styles.title}>Quiz Infermieri</Text>
        <Text style={styles.subtitle}>Preparazione Concorso</Text>
        
        {/* PROGRESS BAR GLOBALE */}
        <View style={styles.progressCard}>
          <Text style={styles.progressTitle}>Progresso Studio</Text>
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
          </View>
          <Text style={styles.progressText}>{progressPercent}% Completato ({totalAttempted} su {totalDB})</Text>
        </View>

        {/* QUICK ACTIONS */}
        <Text style={styles.sectionLabel}>Azioni Rapide:</Text>
        <View style={styles.quickActionsContainer}>
          <TouchableOpacity style={styles.quickActionButton} onPress={() => startQuiz(false, 'non_risposte', 10)} activeOpacity={0.8}>
            <Text style={styles.quickActionEmoji}>⚡</Text>
            <Text style={styles.quickActionTitle}>10 Nuove</Text>
            <Text style={styles.quickActionDesc}>Domande mai viste</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickActionButton} onPress={() => startQuiz(false, 'non_le_sai', 10)} activeOpacity={0.8}>
            <Text style={styles.quickActionEmoji}>🔄</Text>
            <Text style={styles.quickActionTitle}>Correggi</Text>
            <Text style={styles.quickActionDesc}>Ripassa gli errori</Text>
          </TouchableOpacity>
        </View>

        {/* STATISTICHE AVANZATE */}
        <View style={styles.advancedStatsCard}>
          <Text style={styles.advancedStatsTitle}>Statistiche Risposte</Text>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{totalAttempted}</Text>
              <Text style={styles.statLabel}>Fatte</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, {color: '#10b981'}]}>{accuracy}%</Text>
              <Text style={styles.statLabel}>Esatte</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, {color: '#ef4444'}]}>{totalAttempted > 0 ? 100 - accuracy : 0}%</Text>
              <Text style={styles.statLabel}>Errori</Text>
            </View>
          </View>
        </View>

        {/* ULTIMA SIMULAZIONE */}
        {lastExamScore !== null && (
          <View style={[styles.lastExamCard, lastExamScore >= 21 ? styles.cardSuccess : styles.cardFail]}>
            <Text style={styles.lastExamTitle}>Ultima Simulazione Ufficiale</Text>
            <Text style={styles.lastExamScore}>{lastExamScore} / 33</Text>
            <Text style={[styles.lastExamStatus, lastExamScore >= 21 ? {color: '#10b981'} : {color: '#ef4444'}]}>
              {lastExamScore >= 21 ? 'Idoneo 🎉' : 'Non Idoneo ❌'}
            </Text>
          </View>
        )}
      </ScrollView>
    );
  };

  const renderQuizSetup = () => {
    const availableCount = getFilteredQuestions().length;
    return (
      <ScrollView contentContainerStyle={styles.scrollStartContainer} keyboardShouldPersistTaps="handled">
        <Text style={styles.pageTitle}>Allenamento Libero</Text>
        <Text style={styles.pageSubtitle}>Personalizza il tuo quiz</Text>

        <Text style={styles.sectionLabel}>Modalità Quiz:</Text>
        <View style={styles.gridContainer}>
          {[
            { key: 'non_risposte', label: 'Nuove' },
            { key: 'non_le_sai', label: 'Errori' },
            { key: 'ripetile', label: 'Esatte' },
            { key: 'tutte', label: 'Tutte' }
          ].map(mode => (
            <TouchableOpacity 
              key={mode.key} 
              style={[
                styles.gridButton, 
                quizMode === mode.key && styles.gridButtonActive
              ]}
              onPress={() => setQuizMode(mode.key)}
              activeOpacity={0.7}
            >
              <Text style={[styles.gridText, quizMode === mode.key && styles.gridTextActive]}>
                {mode.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        
        <Text style={styles.availableText}>
          Disponibili: <Text style={styles.highlightText}>{availableCount}</Text>
        </Text>

        <Text style={styles.sectionLabel}>Numero di domande:</Text>
        <View style={styles.lengthContainer}>
          {[10, 20, 50, 100, 'all'].map(len => (
            <TouchableOpacity 
              key={len} 
              style={[styles.lengthButton, quizLength === len && styles.lengthButtonActive]}
              onPress={() => setQuizLength(len)}
              activeOpacity={0.7}
            >
              <Text style={[styles.lengthText, quizLength === len && styles.lengthTextActive]}>
                {len === 'all' ? 'Tutte' : len}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity 
          style={[styles.startButton, availableCount === 0 && styles.startButtonDisabled]} 
          onPress={() => startQuiz(false)} 
          activeOpacity={0.8}
          disabled={availableCount === 0}
        >
          <Text style={styles.startButtonText}>Avvia Quiz</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  };

  const renderExamSetup = () => {
    return (
      <ScrollView contentContainerStyle={styles.scrollStartContainer} keyboardShouldPersistTaps="handled">
        <Text style={styles.pageTitle}>Simulazione Esame</Text>
        <Text style={styles.pageSubtitle}>Mettiti alla prova come al concorso</Text>
        
        <View style={styles.examInfoCard}>
          <Text style={styles.examInfoText}>⏱ Tempo massimo: 33 minuti</Text>
          <Text style={styles.examInfoText}>📝 Domande: 33 (scelte a caso)</Text>
          <Text style={styles.examInfoText}>🎯 Regole: Nessun aiuto o risultato parziale</Text>
        </View>

        <TouchableOpacity 
          style={[styles.startButton, {backgroundColor: '#f59e0b', shadowColor: '#f59e0b', marginTop: 32}]} 
          onPress={() => startQuiz(true)} 
          activeOpacity={0.8}
        >
          <Text style={styles.startButtonText}>Avvia Simulazione Ufficiale</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  };

  if (!started) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.mainContent}>
          {activeTab === 'home' && renderHome()}
          {activeTab === 'quiz' && renderQuizSetup()}
          {activeTab === 'exam' && renderExamSetup()}
        </View>
        
        <View style={styles.tabBar}>
          <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('home')} activeOpacity={0.7}>
            <Text style={[styles.tabIcon, activeTab === 'home' && styles.tabIconActive]}>🏠</Text>
            <Text style={[styles.tabText, activeTab === 'home' && styles.tabTextActive]}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('quiz')} activeOpacity={0.7}>
            <Text style={[styles.tabIcon, activeTab === 'quiz' && styles.tabIconActive]}>📝</Text>
            <Text style={[styles.tabText, activeTab === 'quiz' && styles.tabTextActive]}>Quiz</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('exam')} activeOpacity={0.7}>
            <Text style={[styles.tabIcon, activeTab === 'exam' && styles.tabIconActive]}>⏱️</Text>
            <Text style={[styles.tabText, activeTab === 'exam' && styles.tabTextActive]}>Esame</Text>
          </TouchableOpacity>
        </View>
        <StatusBar style="light" />
      </SafeAreaView>
    );
  }

  if (quizFinished) {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollStartContainer}>
          <Text style={styles.title}>Risultato</Text>
          {examSimulation && timeLeft === 0 && (
            <Text style={[styles.subtitle, {color: '#ef4444'}]}>Tempo Scaduto!</Text>
          )}
          
          <View style={styles.statsBadge}>
            <Text style={styles.statsText}>{score} su {sessionAnswers.length} esatte</Text>
          </View>
          
          <TouchableOpacity style={styles.startButton} onPress={() => setStarted(false)} activeOpacity={0.8}>
            <Text style={styles.startButtonText}>Torna alla Home</Text>
          </TouchableOpacity>

          <Text style={[styles.sectionLabel, { marginTop: 40 }]}>Riepilogo delle risposte:</Text>
          <View style={styles.summaryContainer}>
            {sessionAnswers.map((ans, idx) => (
              <View key={idx} style={[styles.summaryCard, ans.isCorrect ? styles.summaryCardCorrect : styles.summaryCardIncorrect]}>
                <Text style={styles.summaryQuestionText}>{ans.numero}. {ans.questionText}</Text>
                
                {!ans.isCorrect && (
                  <View style={styles.summaryDetails}>
                    <Text style={styles.summaryUserAnswerLabel}>Tua risposta:</Text>
                    <Text style={[styles.summaryUserAnswer, ans.userSelectedText === 'Saltata' && {color: '#f59e0b'}]}>
                      {ans.userSelectedText}
                    </Text>
                    <Text style={styles.summaryCorrectAnswerLabel}>Risposta esatta:</Text>
                    <Text style={styles.summaryCorrectAnswer}>{ans.correctText}</Text>
                  </View>
                )}
                
                {ans.isCorrect && (
                  <View style={styles.summaryDetails}>
                     <Text style={styles.summaryCorrectAnswerLabel}>Risposta data:</Text>
                     <Text style={styles.summaryCorrectAnswer}>{ans.correctText}</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        </ScrollView>
        <StatusBar style="light" />
      </SafeAreaView>
    );
  }

  if (!currentQuestion) return null;

  return (
    <SafeAreaView style={styles.container}>
      <Modal
        animationType="fade"
        transparent={true}
        visible={quitModalVisible}
        onRequestClose={() => setQuitModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Termina in anticipo</Text>
            <Text style={styles.modalText}>Sei sicuro di voler terminare il quiz? Vedrai il riepilogo delle domande a cui hai già risposto.</Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setQuitModalVisible(false)} activeOpacity={0.7}>
                <Text style={styles.modalButtonCancelText}>Annulla</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm]} onPress={() => {
                setQuitModalVisible(false);
                if (sessionAnswers.length > 0) {
                  setQuizFinished(true);
                } else {
                  setStarted(false);
                }
              }} activeOpacity={0.7}>
                <Text style={styles.modalButtonConfirmText}>Termina</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Domanda {currentIndex + 1} / {quizQueue.length}</Text>
          {examSimulation && (
             <Text style={[styles.timerText, timeLeft < 300 && {color: '#ef4444'}]}>⏱ {formatTime(timeLeft)}</Text>
          )}
        </View>
        <View style={{flexDirection: 'row', alignItems: 'center'}}>
          <TouchableOpacity onPress={handleQuit} style={styles.quitButton} activeOpacity={0.7}>
            <Text style={styles.quitButtonText}>Esci</Text>
          </TouchableOpacity>
          <View style={styles.scorePill}>
            <Text style={styles.scoreText}>Esatte: {score}</Text>
          </View>
        </View>
      </View>
      
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }}>
          <View style={styles.questionCard}>
            <Text style={styles.questionLabel}>Domanda N.{currentQuestion.numero}</Text>
            <Text style={styles.questionText}>{currentQuestion.domanda}</Text>
          </View>

          <View style={styles.optionsContainer}>
            {shuffledOptions.map((opt) => {
              let isSelected = selectedOption === opt.letter;
              let isCorrect = opt.letter === correctKey;
              
              let buttonStyle = [styles.optionButton];
              let textStyle = [styles.optionText];
              let letterStyle = [styles.optionLetter];
              
              if (selectedOption) {
                if (isCorrect) {
                  buttonStyle.push(styles.optionCorrect);
                  textStyle.push(styles.textCorrect);
                  letterStyle.push(styles.letterCorrect);
                } else if (isSelected) {
                  buttonStyle.push(styles.optionIncorrect);
                  textStyle.push(styles.textIncorrect);
                  letterStyle.push(styles.letterIncorrect);
                } else {
                  buttonStyle.push(styles.optionDisabled);
                  textStyle.push(styles.textDisabled);
                }
              }

              return (
                <TouchableOpacity 
                  key={opt.letter} 
                  style={buttonStyle} 
                  onPress={() => handleSelectOption(opt.letter)}
                  activeOpacity={0.7}
                >
                  <View style={styles.letterCircle}>
                    <Text style={letterStyle}>{opt.letter}</Text>
                  </View>
                  <Text style={textStyle}>{opt.text}</Text>
                </TouchableOpacity>
              );
            })}
            
            {/* Pulsante SALTA */}
            {!selectedOption && (
               <TouchableOpacity 
                 style={[styles.optionButton, styles.skipButton]} 
                 onPress={() => handleSelectOption('SKIP')}
                 activeOpacity={0.7}
               >
                 <Text style={styles.skipButtonText}>Non lo so / Salta ⏭️</Text>
               </TouchableOpacity>
            )}
          </View>

          {selectedOption && (
            <TouchableOpacity style={styles.nextButton} onPress={handleNext} activeOpacity={0.8}>
              <Text style={styles.nextButtonText}>
                {currentIndex + 1 === quizQueue.length ? "Vedi Risultato" : "Prossima Domanda"}
              </Text>
            </TouchableOpacity>
          )}
        </Animated.View>
      </ScrollView>
      <StatusBar style="light" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  mainContent: { flex: 1 },
  scrollStartContainer: { padding: 24, alignItems: 'center', paddingTop: 60, paddingBottom: 40 },
  startContainer: { flex: 1, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', padding: 24 },
  
  tabBar: { flexDirection: 'row', backgroundColor: '#1e293b', paddingBottom: 24, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#334155' },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabIcon: { fontSize: 24, opacity: 0.5, marginBottom: 4 },
  tabIconActive: { opacity: 1 },
  tabText: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  tabTextActive: { color: '#3b82f6' },

  heroGlow: { position: 'absolute', width: 300, height: 300, backgroundColor: '#3b82f6', opacity: 0.15, borderRadius: 150, top: '5%' },
  title: { fontSize: 42, fontWeight: '800', color: '#ffffff', textAlign: 'center', marginBottom: 8, letterSpacing: -1 },
  subtitle: { fontSize: 18, color: '#94a3b8', marginBottom: 32, fontWeight: '500' },
  
  pageTitle: { fontSize: 32, fontWeight: '800', color: '#ffffff', textAlign: 'center', marginBottom: 8, letterSpacing: -1 },
  pageSubtitle: { fontSize: 16, color: '#94a3b8', marginBottom: 32, fontWeight: '500', textAlign: 'center' },
  
  examInfoCard: { backgroundColor: '#1e293b', borderRadius: 20, padding: 24, width: '100%', marginBottom: 24, borderWidth: 1, borderColor: '#334155', gap: 16 },
  examInfoText: { color: '#f8fafc', fontSize: 16, fontWeight: '600' },

  progressCard: { backgroundColor: '#1e293b', borderRadius: 20, padding: 20, width: '100%', marginBottom: 32, borderWidth: 1, borderColor: '#334155' },
  progressTitle: { color: '#94a3b8', fontSize: 14, fontWeight: '700', textTransform: 'uppercase', marginBottom: 16, textAlign: 'center', letterSpacing: 1 },
  progressBarBg: { height: 12, backgroundColor: '#0f172a', borderRadius: 6, overflow: 'hidden', marginBottom: 8 },
  progressBarFill: { height: '100%', backgroundColor: '#3b82f6', borderRadius: 6 },
  progressText: { color: '#cbd5e1', fontSize: 12, textAlign: 'center', fontWeight: '600' },
  
  quickActionsContainer: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, width: '100%', marginBottom: 32 },
  quickActionButton: { flex: 1, backgroundColor: '#1e293b', padding: 16, borderRadius: 20, borderWidth: 1, borderColor: '#334155', alignItems: 'center' },
  quickActionEmoji: { fontSize: 28, marginBottom: 8 },
  quickActionTitle: { color: '#f8fafc', fontSize: 16, fontWeight: '700', marginBottom: 4 },
  quickActionDesc: { color: '#94a3b8', fontSize: 12, textAlign: 'center' },
  
  lastExamCard: { borderRadius: 20, padding: 20, width: '100%', marginBottom: 32, borderWidth: 1, alignItems: 'center' },
  cardSuccess: { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: '#10b981' },
  cardFail: { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: '#ef4444' },
  lastExamTitle: { color: '#f8fafc', fontSize: 14, fontWeight: '700', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 1 },
  lastExamScore: { fontSize: 36, fontWeight: '800', color: '#ffffff', marginBottom: 4 },
  lastExamStatus: { fontSize: 16, fontWeight: '700' },

  advancedStatsCard: { backgroundColor: '#1e293b', borderRadius: 20, padding: 20, width: '100%', marginBottom: 32, borderWidth: 1, borderColor: '#334155' },
  advancedStatsTitle: { color: '#94a3b8', fontSize: 14, fontWeight: '700', textTransform: 'uppercase', marginBottom: 16, textAlign: 'center', letterSpacing: 1 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  statItem: { alignItems: 'center' },
  statValue: { fontSize: 32, fontWeight: '800', color: '#f8fafc', marginBottom: 4 },
  statLabel: { fontSize: 12, color: '#64748b', fontWeight: '600', textTransform: 'uppercase' },

  statsBadge: { backgroundColor: '#1e293b', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: '#334155', marginBottom: 32 },
  statsText: { color: '#cbd5e1', fontSize: 14, fontWeight: '600' },
  
  sectionLabel: { color: '#94a3b8', fontSize: 16, marginBottom: 16, fontWeight: '600', alignSelf: 'flex-start' },
  
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, width: '100%', marginBottom: 16 },
  gridButton: { backgroundColor: '#1e293b', width: '48%', paddingVertical: 16, borderRadius: 16, borderWidth: 1, borderColor: '#334155', alignItems: 'center', justifyContent: 'center' },
  gridButtonActive: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  gridText: { color: '#cbd5e1', fontWeight: '600', fontSize: 14, textAlign: 'center' },
  gridTextActive: { color: '#ffffff' },
  
  availableText: { color: '#64748b', fontSize: 14, marginBottom: 32 },
  highlightText: { color: '#3b82f6', fontWeight: '700' },
  
  lengthContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', gap: 12, width: '100%', marginBottom: 40 },
  lengthButton: { backgroundColor: '#1e293b', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: '#334155' },
  lengthButtonActive: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  lengthText: { color: '#cbd5e1', fontWeight: '600', fontSize: 14 },
  lengthTextActive: { color: '#ffffff' },
  
  startButton: { backgroundColor: '#3b82f6', width: '100%', paddingVertical: 18, borderRadius: 20, alignItems: 'center', shadowColor: '#3b82f6', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16, elevation: 8 },
  startButtonDisabled: { backgroundColor: '#1e293b', shadowOpacity: 0, borderColor: '#334155', borderWidth: 1 },
  startButtonText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 60, paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  headerTitle: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  timerText: { color: '#cbd5e1', fontSize: 16, fontWeight: '700', marginTop: 4 },
  quitButton: { marginRight: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: 'rgba(239, 68, 68, 0.1)', borderWidth: 1, borderColor: '#ef4444' },
  quitButtonText: { color: '#ef4444', fontWeight: '700', fontSize: 14 },
  scorePill: { backgroundColor: '#1e293b', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16 },
  scoreText: { color: '#10b981', fontWeight: '700', fontSize: 14 },
  
  scrollContent: { padding: 24, paddingBottom: 40 },
  questionCard: { backgroundColor: '#1e293b', borderRadius: 24, padding: 24, marginBottom: 24, borderWidth: 1, borderColor: '#334155', shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 16, elevation: 5 },
  questionLabel: { color: '#3b82f6', fontSize: 12, fontWeight: '800', textTransform: 'uppercase', marginBottom: 12, letterSpacing: 1 },
  questionText: { fontSize: 22, fontWeight: '600', color: '#f8fafc', lineHeight: 32 },
  
  optionsContainer: { gap: 16 },
  optionButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', padding: 16, borderRadius: 20, borderWidth: 2, borderColor: '#1e293b' },
  skipButton: { backgroundColor: 'transparent', borderWidth: 2, borderColor: '#334155', justifyContent: 'center', borderStyle: 'dashed', marginTop: 8 },
  skipButtonText: { color: '#94a3b8', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  
  letterCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  optionLetter: { color: '#94a3b8', fontSize: 16, fontWeight: '700' },
  optionText: { flex: 1, fontSize: 16, color: '#cbd5e1', lineHeight: 24 },
  
  optionCorrect: { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: '#10b981' },
  textCorrect: { color: '#10b981', fontWeight: '600' },
  letterCorrect: { color: '#10b981' },
  
  optionIncorrect: { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: '#ef4444' },
  textIncorrect: { color: '#ef4444', fontWeight: '600' },
  letterIncorrect: { color: '#ef4444' },
  
  optionDisabled: { opacity: 0.5 },
  textDisabled: { color: '#64748b' },
  
  nextButton: { backgroundColor: '#3b82f6', paddingVertical: 18, borderRadius: 20, alignItems: 'center', marginTop: 32, shadowColor: '#3b82f6', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16, elevation: 8 },
  nextButtonText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  
  summaryContainer: { width: '100%', gap: 16 },
  summaryCard: { backgroundColor: '#1e293b', borderRadius: 16, padding: 20, borderWidth: 1 },
  summaryCardCorrect: { borderColor: '#10b981' },
  summaryCardIncorrect: { borderColor: '#ef4444' },
  summaryQuestionText: { fontSize: 16, fontWeight: '600', color: '#f8fafc', marginBottom: 12, lineHeight: 24 },
  summaryDetails: { backgroundColor: '#0f172a', padding: 12, borderRadius: 8 },
  summaryUserAnswerLabel: { fontSize: 12, color: '#94a3b8', marginBottom: 4, fontWeight: '700', textTransform: 'uppercase' },
  summaryUserAnswer: { fontSize: 14, color: '#ef4444', marginBottom: 12 },
  summaryCorrectAnswerLabel: { fontSize: 12, color: '#94a3b8', marginBottom: 4, fontWeight: '700', textTransform: 'uppercase' },
  summaryCorrectAnswer: { fontSize: 14, color: '#10b981' },
  
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.7)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalContent: { backgroundColor: '#1e293b', borderRadius: 24, padding: 24, width: '100%', maxWidth: 400, borderWidth: 1, borderColor: '#334155', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 10 },
  modalTitle: { color: '#f8fafc', fontSize: 22, fontWeight: '800', marginBottom: 12, textAlign: 'center' },
  modalText: { color: '#94a3b8', fontSize: 16, lineHeight: 24, textAlign: 'center', marginBottom: 24 },
  modalButtons: { flexDirection: 'row', gap: 12 },
  modalButton: { flex: 1, paddingVertical: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  modalButtonCancel: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#64748b' },
  modalButtonConfirm: { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderWidth: 1, borderColor: '#ef4444' },
  modalButtonCancelText: { color: '#cbd5e1', fontSize: 16, fontWeight: '700' },
  modalButtonConfirmText: { color: '#ef4444', fontSize: 16, fontWeight: '700' },
});
