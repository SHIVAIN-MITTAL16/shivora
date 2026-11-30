import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react'
import {
  House, MessageCircle, CalendarDays, Brain, UserRound, Mic, Sparkles, Focus,
  Sun, Moon, ChevronRight, Settings2, Clock3, Heart, BookOpen, Compass,
  ShieldCheck, ArrowRight, ArrowUp, GraduationCap, WalletCards
} from 'lucide-react'
import { AnimatedModal } from '@/components/ui/animated-modal'
import { AppleCardsCarousel, type CapabilityCard } from '@/components/ui/apple-cards-carousel'
import { CanvasRevealEffect } from '@/components/ui/canvas-reveal-effect'
import { ExpandableCards } from '@/components/ui/expandable-cards'
import { ExpandOnHover } from '@/components/ui/expand-on-hover'
import { FloatingDock, type DockItem } from '@/components/ui/floating-dock'
import { GooeyInput } from '@/components/ui/gooey-input'
import { ImagesSlider, type WalkthroughSlide } from '@/components/ui/images-slider'
import { NavbarMenu } from '@/components/ui/navbar-menu'
import { PlaceholdersAndVanishInput } from '@/components/ui/placeholders-and-vanish-input'
import { WavyBackground } from '@/components/ui/wavy-background'
import { DayPlanManager } from '@/components/DayPlanManager'
import { MemoryManager } from '@/components/MemoryManager'
import { StudentPlanner } from '@/components/StudentPlanner'
import { ProfessionalPlanner } from '@/components/ProfessionalPlanner'
import { understandMedicineReminder } from '@/intelligence/medicine-reminder'
import { motionEase, motionTiming, reducedScreenVariants, screenVariants } from '@/lib/motion'
import { getGreetingCopy } from '@/lib/local-time'
import { readStudentStudyPlan, writeApprovedStudentStudyPlan, type StudentStudyPlan } from '@/intelligence/student-planner'
import {
  readApprovedProfessionalPlan,
  writeApprovedProfessionalPlan,
  type FinanceReminderCandidate,
  type ProfessionalFinancePlan,
} from '@/intelligence/professional-finance'
import {
  cancelNativeReminder,
  completeNativeReminder,
  createReminderScheduleInput,
  deleteNativeReminder,
  isNativeReminderBridgeAvailable,
  listNativeReminders,
  openNativeExactAlarmSettings,
  openNativeNotificationSettings,
  requestNativeNotificationPermission,
  scheduleNativeReminder,
  setNativeReminderSpeech,
  snoozeNativeReminder,
  updateNativeReminder,
  type NativeReminderResult,
  type NativeReminderSnapshot,
} from '@/lib/native-reminders'
import { useLocalClock } from '@/hooks/use-local-clock'
import { checkConfirmation } from '@/intelligence/execute'
import { removeMemory, upsertMemory } from '@/intelligence/memory'
import { readMemories, readPlannerState, writeMemories, writePlannerState } from '@/intelligence/storage'
import {
  approveVoicePlan,
  createVoiceSubmissionGate,
  interpretingVoiceActionStatus,
  interpretVoiceTranscript,
  readyVoiceActionStatus,
  transcriptVoiceActionStatus,
  voiceActionStatusForApproval,
  voiceActionStatusForResult,
  type VoiceActionStatus,
} from '@/intelligence/voice-workflow'
import type {
  DayPlan,
  MemoryRecord,
  PipelineResult,
  PlannerState,
  TaskRecord,
  TemporaryConversationContext,
} from '@/intelligence/types'
import './App.css'

type Tab = 'Home' | 'Talk' | 'Everyday' | 'Student Planner' | 'Professional Planner' | 'Memory' | 'Presence'
type Persona = 'Parent' | 'Friend' | 'Teacher' | 'Mentor'
type PipelineFeedback = Extract<PipelineResult, { kind: 'invalid' | 'clarification' | 'unsupported' | 'cancelled' }>

const INTRO_KEY = 'shivora:intro-complete'
const INTRO_DURATION = 3200
const screenTransition = { duration: motionTiming.standard, ease: motionEase }

const tabs = [
  { name: 'Home' as Tab, icon: House },
  { name: 'Talk' as Tab, icon: MessageCircle },
  { name: 'Everyday' as Tab, icon: CalendarDays },
  { name: 'Student Planner' as Tab, icon: GraduationCap },
  { name: 'Professional Planner' as Tab, icon: WalletCards },
  { name: 'Memory' as Tab, icon: Brain },
  { name: 'Presence' as Tab, icon: UserRound },
]

const navigationItems: DockItem<Tab>[] = tabs.map(({ name, icon }) => ({ title: name, icon }))

const personas = [
  { name: 'Parent' as Persona, description: 'Warm, patient and reassuring', icon: Heart },
  { name: 'Friend' as Persona, description: 'Natural, candid and familiar', icon: MessageCircle },
  { name: 'Teacher' as Persona, description: 'Clear, curious and structured', icon: BookOpen },
  { name: 'Mentor' as Persona, description: 'Direct, analytical and focused', icon: Compass },
]

const quickActions = [
  { icon: CalendarDays, label: 'Plan my day', prompt: 'Help me plan my day.' },
  { icon: WalletCards, label: 'Budget', prompt: 'Help me organise my monthly finances.' },
  { icon: Brain, label: 'Think with me', prompt: 'Help me think through a decision.' },
  { icon: Sparkles, label: 'Explore something', prompt: 'Help me explore something new.' },
  { icon: Clock3, label: 'Remember this', prompt: 'I want to remember something.' },
]

const everydaySections = [
  {
    icon: Clock3,
    title: 'Plans and reminders',
    description: 'Your saved tasks and due times.',
    detail: 'Review each task in your day plan.',
  },
  {
    icon: Sun,
    title: 'Daily routines',
    description: 'Small habits for a steadier day.',
    detail: 'Routines you choose to create appear here.',
  },
  {
    icon: Moon,
    title: 'Things to revisit',
    description: 'Thoughts worth returning to.',
    detail: 'Keep the ideas you want to revisit close.',
  },
]

const memorySections = [
  {
    icon: UserRound,
    title: 'Preferences',
    detail: 'Edit or remove saved preferences above.',
  },
  {
    icon: Sparkles,
    title: 'Goals and aspirations',
    detail: 'Save goals you choose.',
  },
  {
    icon: Settings2,
    title: 'Privacy and controls',
    detail: 'Memories stay in this browser on this device. They are not encrypted, synced or sent to a service. Personas are styles, not real voices; any voice likeness requires consent.',
  },
]

const walkthroughSlides: WalkthroughSlide[] = [
  {
    title: 'Write or dictate a request.',
    description: 'Review it before submitting.',
    visual: (
      <div className="walkthrough-art art-composer" aria-hidden="true">
        <span className="art-dot" />
        <span className="art-line wide" />
        <span className="art-line" />
        <span className="art-button"><ArrowRight size={17} /></span>
      </div>
    ),
  },
  {
    title: 'Choose a style.',
    description: 'Parent, Friend, Teacher or Mentor.',
    visual: (
      <div className="walkthrough-art art-presence" aria-hidden="true">
        <span>Parent</span><span>Friend</span><span>Teacher</span><span>Mentor</span>
      </div>
    ),
  },
  {
    title: 'Save useful details.',
    description: 'Edit or remove them anytime.',
    visual: (
      <div className="walkthrough-art art-memory" aria-hidden="true">
        <span className="art-memory-center"><ShieldCheck size={26} /></span>
        <i /><i /><i />
      </div>
    ),
  },
]

const capabilityCards: CapabilityCard[] = [
  {
    eyebrow: 'TALK',
    title: 'A clear place to begin',
    description: 'Write or dictate, then review your words.',
    detail: 'Review each task before saving.',
    icon: <MessageCircle size={21} aria-hidden="true" />,
  },
  {
    eyebrow: 'PRESENCE',
    title: 'Communication, your way',
    description: 'Choose a style that feels right for you.',
    detail: 'Choose Parent, Friend, Teacher or Mentor.',
    icon: <UserRound size={21} aria-hidden="true" />,
  },
  {
    eyebrow: 'MEMORY',
    title: 'Context with your control',
    description: 'Save what matters to you.',
    detail: 'Save details, then edit or remove them.',
    icon: <Brain size={21} aria-hidden="true" />,
  },
]

function shouldShowIntro() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    return localStorage.getItem(INTRO_KEY) !== 'true' && !reducedMotion
  } catch {
    return !reducedMotion
  }
}

function HomeScreen({
  persona,
  onTalk,
  onPrompt,
  onStudyPlanner,
  onProfessionalPlanner,
  reducedMotion,
  greeting,
}: {
  persona: Persona
  onTalk: () => void
  onPrompt: (prompt: string) => void
  onStudyPlanner: () => void
  onProfessionalPlanner: () => void
  reducedMotion: boolean
  greeting: { title: string; supportingText: string }
}) {
  const pointerX = useMotionValue(0)
  const pointerY = useMotionValue(0)
  const faceX = useSpring(pointerX, { stiffness: 70, damping: 24, mass: 0.8 })
  const faceY = useSpring(pointerY, { stiffness: 70, damping: 24, mass: 0.8 })

  function moveIntelligence(event: PointerEvent<HTMLElement>) {
    if (reducedMotion || event.pointerType !== 'mouse') return
    const bounds = event.currentTarget.getBoundingClientRect()
    pointerX.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 7)
    pointerY.set(((event.clientY - bounds.top) / bounds.height - 0.5) * 5)
  }

  function resetIntelligence() {
    pointerX.set(0)
    pointerY.set(0)
  }

  return (
    <motion.section
      className="screen home-screen"
      key="Home"
      variants={reducedMotion ? reducedScreenVariants : screenVariants}
      initial="initial"
      animate="enter"
      exit="exit"
      transition={screenTransition}
    >
      <section
        className="home-hero"
        aria-labelledby="home-title"
        onPointerMove={moveIntelligence}
        onPointerLeave={resetIntelligence}
      >
        <div className="home-hero-art" aria-hidden="true">
          <WavyBackground className="home-hero-waves" reducedMotion={reducedMotion} />
          <motion.img
            className="home-presence-face"
            src="/shivora-presence.png"
            alt=""
            loading="eager"
            fetchPriority="high"
            style={{ x: faceX, y: faceY }}
            initial={{ opacity: 0, scale: reducedMotion ? 1.02 : 1.08 }}
            animate={{ opacity: 1, scale: reducedMotion ? 1.02 : [1.035, 1.065, 1.035] }}
            transition={reducedMotion
              ? { duration: 0.4 }
              : { opacity: { duration: 1.1 }, scale: { duration: 18, repeat: Infinity, ease: 'easeInOut' } }}
          />
          <div className="home-hero-light" />
          <div className="home-hero-grain" />
        </div>
        <div className="home-hero-copy">
          <motion.span
            className="micro-label"
            initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...screenTransition, delay: reducedMotion ? 0 : 0.12 }}
          >
            PERSONAL INTELLIGENCE
          </motion.span>
          <div className="home-title-mask">
            <motion.h1
              id="home-title"
              initial={{ opacity: 0, y: reducedMotion ? 0 : 24, filter: reducedMotion ? 'none' : 'blur(10px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ ...screenTransition, delay: reducedMotion ? 0 : 0.2 }}
            >
              {greeting.title}<span className="period">.</span>
            </motion.h1>
          </div>
          <motion.p
            className="home-hero-subtitle"
            initial={{ opacity: 0, y: reducedMotion ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...screenTransition, delay: reducedMotion ? 0 : 0.34 }}
          >
            {greeting.supportingText}
          </motion.p>
        </div>

        <motion.button
          className="listen-button"
          onClick={onTalk}
          whileHover={reducedMotion ? undefined : { y: -2, scale: 1.015 }}
          whileTap={reducedMotion ? undefined : { scale: 0.97 }}
          transition={{ duration: 0.18 }}
        >
          <Mic size={21} strokeWidth={1.7} />
          <span>Start a conversation</span>
          <ArrowUp size={17} />
        </motion.button>
      </section>

      <div className="quick-section">
        <div className="section-title-row">
          <div>
            <span className="micro-label">QUICK ACTIONS</span>
            <h2>What would you like to do?</h2>
          </div>
          <Sparkles size={18} />
        </div>
        <div className="quick-grid">
          {quickActions.map((action, index) => (
            <motion.button
              key={action.label}
              className="quick-card"
              onClick={() => action.label === 'Plan my day' ? onStudyPlanner() : action.label === 'Budget' ? onProfessionalPlanner() : onPrompt(action.prompt)}
              whileTap={reducedMotion ? undefined : { scale: 0.97 }}
              initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                ...screenTransition,
                delay: reducedMotion ? 0 : 0.12 + index * 0.055,
              }}
            >
              <action.icon size={21} strokeWidth={1.6} />
              <span>{action.label}</span>
              <ChevronRight size={15} className="quick-arrow" />
            </motion.button>
          ))}
        </div>
      </div>

      <div className="presence-strip">
        <div className="presence-avatar">S.</div>
        <div>
          <span className="micro-label">YOUR CURRENT PRESENCE</span>
          <strong>{persona}</strong>
        </div>
        <span className="presence-edit">PERSONALISED</span>
      </div>

      <AppleCardsCarousel cards={capabilityCards} />
      <ImagesSlider slides={walkthroughSlides} />
    </motion.section>
  )
}

function TalkScreen({
  message,
  onMessageChange,
  feedback,
  workflowStatus,
  onSubmitMessage,
  onCancelPlanning,
  reducedMotion,
}: {
  message: string
  onMessageChange: (value: string) => void
  feedback: PipelineFeedback | null
  workflowStatus: VoiceActionStatus
  onSubmitMessage: (value: string) => void
  onCancelPlanning: () => void
  reducedMotion: boolean
}) {
  const [starterSearch, setStarterSearch] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [vanishing, setVanishing] = useState(false)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const filteredStarters = quickActions.filter(({ label, prompt }) => label !== 'Budget' &&
    `${label} ${prompt}`.toLowerCase().includes(starterSearch.trim().toLowerCase()),
  )

  function openReview() {
    if (!message.trim()) return
    composerRef.current?.blur()
    setVanishing(true)
    setReviewOpen(true)
  }

  function closeReview() {
    setReviewOpen(false)
    setVanishing(false)
  }

  function submitReviewedMessage() {
    const submittedMessage = message.trim()
    closeReview()
    onSubmitMessage(submittedMessage)
  }

  function focusComposer() {
    composerRef.current?.focus()
  }

  return (
    <motion.section
      className="screen talk-screen"
      key="Talk"
      variants={reducedMotion ? reducedScreenVariants : screenVariants}
      initial="initial"
      animate="enter"
      exit="exit"
      transition={screenTransition}
    >
      <div className="screen-heading">
        <span className="micro-label">A SPACE FOR YOUR THOUGHTS</span>
        <h1>Let's talk<span className="period">.</span></h1>
      </div>

      <WavyBackground reducedMotion={reducedMotion} viewBox="0 320 1440 580">
        <div className="talk-visual" aria-hidden="true" />
      </WavyBackground>

      <div className="wispr-instruction">
        <span className="dictation-mark" aria-hidden="true"><Mic size={14} /></span>
        <div className="wispr-instruction-copy">
          <span className="micro-label">DEVICE DICTATION</span>
          <p><strong>Speak naturally. Review your request before saving.</strong></p>
        </div>
        <button className="wispr-focus-button" type="button" onClick={focusComposer}>
          <Focus size={15} aria-hidden="true" />
          Focus transcript
        </button>
      </div>

      <motion.div
        className="composer-entry"
        initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...screenTransition, delay: reducedMotion ? 0 : 0.08 }}
      >
        <div
          className={`pipeline-feedback workflow-status workflow-${workflowStatus.phase}`}
          role={workflowStatus.phase === 'failure' || workflowStatus.phase === 'unsupported' ? 'alert' : 'status'}
          aria-live={workflowStatus.phase === 'failure' || workflowStatus.phase === 'unsupported' ? 'assertive' : 'polite'}
          aria-busy={workflowStatus.phase === 'interpreting'}
        >
          <div className="pipeline-feedback-heading">
            <span className="micro-label">
              {workflowStatus.phase === 'ready' && 'READY FOR DICTATION'}
              {workflowStatus.phase === 'transcript' && 'TRANSCRIPT RECEIVED'}
              {workflowStatus.phase === 'interpreting' && 'INTERPRETING REQUEST'}
              {workflowStatus.phase === 'clarification' && 'CLARIFICATION REQUIRED'}
              {workflowStatus.phase === 'awaiting-approval' && 'ACTION AWAITING APPROVAL'}
              {workflowStatus.phase === 'approved' && 'ACTION APPROVED AND SAVED'}
              {workflowStatus.phase === 'unsupported' && 'UNSUPPORTED REQUEST'}
              {workflowStatus.phase === 'failure' && 'REQUEST NOT COMPLETED'}
            </span>
          </div>
          <p>{workflowStatus.message}</p>
          {feedback?.kind === 'clarification' && (
            <button className="text-action" type="button" onClick={onCancelPlanning}>
              Cancel plan
            </button>
          )}
        </div>
        <PlaceholdersAndVanishInput
          value={message}
          onValueChange={onMessageChange}
          onSubmit={openReview}
          inputRef={composerRef}
          vanishing={vanishing}
        />
      </motion.div>

      <div className="starter-tools">
        <div className="starter-search-row">
          <p className="micro-label">A PLACE TO BEGIN</p>
          <GooeyInput
            value={starterSearch}
            onChange={setStarterSearch}
            onClear={() => setStarterSearch('')}
          />
        </div>
        <div className="starter-list" role="group" aria-label="Conversation starters">
          {filteredStarters.map(({ icon: Icon, label, prompt }) => (
            <button
              type="button"
              className="starter-chip"
              key={label}
              onClick={() => {
                onMessageChange(prompt)
                composerRef.current?.focus()
              }}
            >
              <Icon size={15} aria-hidden="true" />
              {label}
            </button>
          ))}
          {filteredStarters.length === 0 && (
            <p className="starter-empty">No matches. Write your own request.</p>
          )}
        </div>
      </div>

      <AnimatedModal
        open={reviewOpen}
        onClose={closeReview}
        title="Review your message"
        footer={
          <>
            <button type="button" className="modal-secondary" onClick={closeReview}>Keep editing</button>
            <button type="button" className="modal-primary" onClick={submitReviewedMessage}>Submit request</button>
          </>
        }
      >
        <div className="review-message">
          <span className="micro-label">YOUR DRAFT</span>
          <p>{message.trim()}</p>
        </div>
      </AnimatedModal>
    </motion.section>
  )
}

function EverydayScreen({
  reducedMotion,
  pendingPlan,
  workflowStatus,
  plannerState,
  plannerReady,
  plannerError,
  nativeReminderSnapshot,
  nativeReminderErrors,
  onChangePlan,
  onApprovePlan,
  onDiscardPlan,
  onUpdateTask,
  onDeleteTask,
  onScheduleNativeReminder,
  onCancelNativeReminder,
  onSnoozeNativeReminder,
  onSetNativeReminderSpeech,
  onRequestNativeNotifications,
  onOpenNativeNotificationSettings,
  onOpenNativeExactAlarmSettings,
  onSubmitMessage,
}: {
  reducedMotion: boolean
  pendingPlan: DayPlan | null
  workflowStatus: VoiceActionStatus
  plannerState: PlannerState
  plannerReady: boolean
  plannerError: string | null
  nativeReminderSnapshot: NativeReminderSnapshot
  nativeReminderErrors: Record<string, string>
  onChangePlan: (plan: DayPlan) => void
  onApprovePlan: (plan: DayPlan) => boolean
  onDiscardPlan: () => void
  onUpdateTask: (taskId: string, updates: Partial<Pick<TaskRecord, 'title' | 'dueDate' | 'timeText' | 'timeQualifier' | 'timeNeedsClarification' | 'recurrence' | 'status'>>) => boolean
  onDeleteTask: (taskId: string) => boolean
  onScheduleNativeReminder: (task: TaskRecord) => void
  onCancelNativeReminder: (taskId: string) => void
  onSnoozeNativeReminder: (taskId: string) => void
  onSetNativeReminderSpeech: (taskId: string, enabled: boolean) => void
  onRequestNativeNotifications: () => void
  onOpenNativeNotificationSettings: () => void
  onOpenNativeExactAlarmSettings: () => void
  onSubmitMessage: (value: string) => void
}) {
  return (
    <motion.section
      className="screen inner-screen"
      key="Everyday"
      variants={reducedMotion ? reducedScreenVariants : screenVariants}
      initial="initial"
      animate="enter"
      exit="exit"
      transition={screenTransition}
    >
      <span className="micro-label">PLANS AND REMINDERS</span>
      <h1>Your everyday<span className="period">.</span></h1>
      <MedicineReminderEntry pending={pendingPlan !== null} onSubmitMessage={onSubmitMessage} />
      {plannerState.tasks.length === 0 && !pendingPlan && (
        <>
          <motion.div
            className="empty-state-mark"
            aria-hidden="true"
            initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={screenTransition}
          >
            <CalendarDays size={35} strokeWidth={1.1} />
          </motion.div>
          <h2>No tasks yet.</h2>
          <p className="empty-description">Start a plan in Talk.</p>
        </>
      )}
      <DayPlanManager
        pendingPlan={pendingPlan}
        tasks={plannerState.tasks}
        canPersist={plannerReady}
        storageError={plannerError}
        onChangePlan={onChangePlan}
        onApprovePlan={onApprovePlan}
        onDiscardPlan={onDiscardPlan}
        onUpdateTask={onUpdateTask}
        onDeleteTask={onDeleteTask}
        nativeReminderSnapshot={nativeReminderSnapshot}
        nativeReminderErrors={nativeReminderErrors}
        onScheduleNativeReminder={onScheduleNativeReminder}
        onCancelNativeReminder={onCancelNativeReminder}
        onSnoozeNativeReminder={onSnoozeNativeReminder}
        onSetNativeReminderSpeech={onSetNativeReminderSpeech}
        onRequestNativeNotifications={onRequestNativeNotifications}
        onOpenNativeNotificationSettings={onOpenNativeNotificationSettings}
        onOpenNativeExactAlarmSettings={onOpenNativeExactAlarmSettings}
      />
      {(nativeReminderSnapshot.error || nativeReminderErrors.__global) && (
        <p className="task-reminder-error" role="alert">
          {nativeReminderSnapshot.error ?? nativeReminderErrors.__global}
        </p>
      )}
      {(workflowStatus.phase === 'awaiting-approval' || workflowStatus.phase === 'approved') && (
        <p
          className={`workflow-save-confirmation workflow-${workflowStatus.phase}`}
          role="status"
          aria-live="polite"
        >
          {workflowStatus.message}
        </p>
      )}
      <ExpandableCards items={everydaySections} />
    </motion.section>
  )
}

function MedicineReminderEntry({ pending, onSubmitMessage }: { pending: boolean; onSubmitMessage: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<string[]>([])
  const [followUp, setFollowUp] = useState('')

  useEffect(() => () => document.documentElement.classList.remove('planner-keyboard-open'), [])

  function submit() {
    const text = input.trim()
    if (!text) return
    const nextMessages = [...messages, text]
    const result = understandMedicineReminder(nextMessages)
    setMessages(nextMessages)
    setInput('')
    if (result.question) {
      setFollowUp(result.question)
      return
    }
    if (result.proposal) {
      setFollowUp('I have prepared the reminder below. Review the medicine, time and repeat schedule, then approve it to save.')
      onSubmitMessage(result.proposal.requestText)
    }
  }

  return <section className="medicine-reminder-entry" aria-label="Medicine reminder">
    <button className="medicine-reminder-toggle" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <span><span className="micro-label">EVERYDAY REMINDERS</span><strong>Medicine reminder</strong><small>Use instructions from your clinician or caregiver.</small></span>
      <span aria-hidden="true">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="medicine-reminder-conversation">
      <p className="medicine-safety-note">SHIVORA does not recommend or change medicines.</p>
      <div className="medicine-conversation-log" aria-live="polite">
        {messages.map((message, index) => <p className="medicine-user-message" key={`${index}-${message}`}>{message}</p>)}
        {followUp && <p className="medicine-assistant-message">{followUp}</p>}
        {pending && <p className="medicine-assistant-message">Your reminder is waiting for approval below. It has not been saved or scheduled yet.</p>}
      </div>
      {!pending && <div className="medicine-reminder-form">
        <label htmlFor="medicine-reminder-input">Describe the reminder</label>
        <PlaceholdersAndVanishInput
          value={input}
          onValueChange={setInput}
          onSubmit={submit}
          inputId="medicine-reminder-input"
          inputLabel="Describe the medicine reminder"
          onFocus={() => document.documentElement.classList.add('planner-keyboard-open')}
          onBlur={() => document.documentElement.classList.remove('planner-keyboard-open')}
        />
        <span className="medicine-dictation-help">Use your keyboard microphone to dictate.</span>
      </div>}
    </div>}
  </section>
}

function MemoryScreen({
  reducedMotion,
  memories,
  memoryReady,
  memoryError,
  onSaveMemory,
  onDeleteMemory,
}: {
  reducedMotion: boolean
  memories: MemoryRecord[]
  memoryReady: boolean
  memoryError: string | null
  onSaveMemory: (content: string, memoryId?: string) => boolean
  onDeleteMemory: (memoryId: string) => boolean
}) {
  return (
    <motion.section
      className="screen inner-screen"
      key="Memory"
      variants={reducedMotion ? reducedScreenVariants : screenVariants}
      initial="initial"
      animate="enter"
      exit="exit"
      transition={screenTransition}
    >
      <span className="micro-label">YOUR CONTEXT, YOUR CONTROL</span>
      <h1>A mind that grows<span className="period">.</span></h1>
      <motion.div
        className="memory-visual"
        aria-hidden="true"
        initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={screenTransition}
      >
        <svg className="memory-connections" viewBox="0 0 190 190" aria-hidden="true">
          <motion.path
            d="M56 49 139 64M56 49 72 146M139 64 72 146"
            initial={{ opacity: reducedMotion ? 0.35 : 0 }}
            whileInView={{ opacity: 0.35 }}
            viewport={{ once: true }}
            transition={{ duration: reducedMotion ? 0 : 0.55 }}
          />
        </svg>
        <motion.div
          className="memory-node node-one"
          initial={{ opacity: reducedMotion ? 1 : 0, scale: reducedMotion ? 1 : 0.6 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: reducedMotion ? 0 : 0.35, delay: reducedMotion ? 0 : 0.06 }}
        />
        <motion.div
          className="memory-node node-two"
          initial={{ opacity: reducedMotion ? 1 : 0, scale: reducedMotion ? 1 : 0.6 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: reducedMotion ? 0 : 0.35, delay: reducedMotion ? 0 : 0.14 }}
        />
        <motion.div
          className="memory-node node-three"
          initial={{ opacity: reducedMotion ? 1 : 0, scale: reducedMotion ? 1 : 0.6 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: reducedMotion ? 0 : 0.35, delay: reducedMotion ? 0 : 0.22 }}
        />
        <div className="memory-centre"><Brain size={33} /></div>
      </motion.div>
      <h2>Your personal context</h2>
      <MemoryManager
        memories={memories}
        canPersist={memoryReady}
        storageError={memoryError}
        onSave={onSaveMemory}
        onDelete={onDeleteMemory}
      />
      <div className="expandable-list">
        {memorySections.map(({ icon: Icon, title, detail }, index) => (
          <motion.details
            className="feature-card"
            key={title}
            initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ ...screenTransition, delay: reducedMotion ? 0 : index * 0.05 }}
          >
            <summary>
              <Icon size={19} aria-hidden="true" />
              <span>{title}</span>
              <ChevronRight size={17} className="feature-chevron" aria-hidden="true" />
            </summary>
            <p>{detail}</p>
          </motion.details>
        ))}
      </div>
    </motion.section>
  )
}

function PresenceScreen({
  persona,
  onSelect,
  reducedMotion,
}: {
  persona: Persona
  onSelect: (persona: Persona) => void
  reducedMotion: boolean
}) {
  return (
    <motion.section
      className="screen inner-screen"
      key="Presence"
      variants={reducedMotion ? reducedScreenVariants : screenVariants}
      initial="initial"
      animate="enter"
      exit="exit"
      transition={screenTransition}
    >
      <span className="micro-label">PRESENCE</span>
      <h1>Choose your presence<span className="period">.</span></h1>
      <div className="presence-reveal" key={persona} role="img" aria-label={`Selected presence: ${persona}`}>
        <CanvasRevealEffect active />
        <img className="presence-face" src="/shivora-presence.png" alt="" />
        <div className="presence-reveal-center">
          <span className="presence-live-dot" />
        </div>
      </div>
      <ExpandOnHover
        items={personas.map(({ name, ...item }) => ({ id: name, label: name, ...item }))}
        selected={persona}
        onSelect={onSelect}
      />
    </motion.section>
  )
}

function App() {
  const [tab, setTab] = useState<Tab>('Home')
  const [persona, setPersona] = useState<Persona>('Friend')
  const [talkDraft, setTalkDraft] = useState('')
  const [plannerStore, setPlannerStore] = useState(() => readPlannerState())
  const [studentPlan, setStudentPlan] = useState<StudentStudyPlan | null>(() => readStudentStudyPlan())
  const [studentPlanStorageReady] = useState(() => {
    try { void localStorage.length; return true }
    catch { return false }
  })
  const [studentPlanStorageError, setStudentPlanStorageError] = useState<string | null>(null)
  const [professionalFinanceStore, setProfessionalFinanceStore] = useState(() => readApprovedProfessionalPlan())
  const plannerStoreRef = useRef(plannerStore)
  const [memoryStore, setMemoryStore] = useState(() => readMemories())
  const [nativeReminderSnapshot, setNativeReminderSnapshot] = useState<NativeReminderSnapshot>(() => ({
    available: isNativeReminderBridgeAvailable(),
    reminders: [],
    notificationPermission: null,
    exactAlarmPermission: null,
  }))
  const [nativeReminderErrors, setNativeReminderErrors] = useState<Record<string, string>>({})
  const [pendingPlan, setPendingPlan] = useState<DayPlan | null>(null)
  const [conversationContext, setConversationContext] = useState<TemporaryConversationContext>({})
  const [pipelineFeedback, setPipelineFeedback] = useState<PipelineFeedback | null>(null)
  const [voiceStatus, setVoiceStatus] = useState<VoiceActionStatus>(readyVoiceActionStatus())
  const voiceSubmissionGate = useRef(createVoiceSubmissionGate())
  const interpretationTimer = useRef<number | null>(null)
  const reducedMotion = useReducedMotion() ?? false
  const localClock = useLocalClock()
  const greeting = getGreetingCopy(localClock.greetingPeriod)
  const [showIntro, setShowIntro] = useState(shouldShowIntro)
  const introSkipRef = useRef<HTMLButtonElement>(null)

  function navigateToTab(nextTab: Tab) {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    setTab(nextTab)
  }

  useEffect(() => () => {
    if (interpretationTimer.current !== null) window.clearTimeout(interpretationTimer.current)
  }, [])

  useEffect(() => {
    function handleNativeAssistantAction(event: Event) {
      const action = (event as CustomEvent<{ action?: string }>).detail?.action
      const prompts: Record<string, string> = {
        Appointments: 'Help me plan my day: prepare for my appointments.',
      }

      if (action === 'Plan my day' || action === 'Student Planner') {
        setTab('Student Planner')
      } else if (action === 'Budget' || action === 'Professional Planner') {
        setTab('Professional Planner')
      } else if (action === 'Remember') {
        setTab('Memory')
      } else if (action === 'Talk') {
        setTab('Talk')
      } else if (action && prompts[action]) {
        setTalkDraft(prompts[action])
        setTab('Talk')
      } else {
        return
      }

      voiceSubmissionGate.current.reset()
      setConversationContext({})
      setPipelineFeedback(null)
      setVoiceStatus(readyVoiceActionStatus())
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }

    window.addEventListener('shivora:assistant-action', handleNativeAssistantAction)
    document.documentElement.dataset.shivoraAssistantReady = 'true'
    return () => {
      window.removeEventListener('shivora:assistant-action', handleNativeAssistantAction)
      delete document.documentElement.dataset.shivoraAssistantReady
    }
  }, [])

  useEffect(() => {
    plannerStoreRef.current = plannerStore
  }, [plannerStore])

  const applyNativeReminderSnapshot = useCallback((snapshot: NativeReminderSnapshot) => {
    setNativeReminderSnapshot(snapshot)
    if (!plannerStoreRef.current.ready || !snapshot.available) return
    const completedReminderIds = new Set(
      snapshot.reminders
        .filter((reminder) => reminder.status === 'completed')
        .map((reminder) => reminder.id),
    )
    const current = plannerStoreRef.current
    if (!current.data.tasks.some((task) => task.status !== 'completed' && completedReminderIds.has(task.id))) return
    const nextState: PlannerState = {
      ...current.data,
      tasks: current.data.tasks.map((task) =>
        completedReminderIds.has(task.id) ? { ...task, status: 'completed', updatedAt: new Date().toISOString() } : task,
      ),
    }
    const saved = writePlannerState(nextState)
    if (saved.ok) {
      const nextStore = { data: nextState, error: null, ready: true }
      plannerStoreRef.current = nextStore
      setPlannerStore(nextStore)
    } else {
      setPlannerStore((currentStore) => ({ ...currentStore, error: saved.error }))
    }
  }, [])

  const refreshNativeReminders = useCallback(async (isActive?: () => boolean) => {
    const snapshot = await listNativeReminders()
    if (!isActive || isActive()) applyNativeReminderSnapshot(snapshot)
  }, [applyNativeReminderSnapshot])

  useEffect(() => {
    let active = true
    async function refresh() {
      try {
        await refreshNativeReminders(() => active)
      } catch (error) {
        console.error('SHIVORA could not load native reminder status.', error)
        if (active) {
          setNativeReminderSnapshot((current) => ({
            ...current,
            error: 'Android reminder status could not be loaded.',
          }))
        }
      }
    }
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') void refresh()
    }
    void refresh()
    const timer = window.setInterval(refreshWhenVisible, 15_000)
    window.addEventListener('focus', refreshWhenVisible)
    window.addEventListener('pageshow', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshWhenVisible)
      window.removeEventListener('pageshow', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [refreshNativeReminders])

  async function runNativeReminderCommand(
    taskId: string,
    command: () => Promise<NativeReminderResult>,
  ): Promise<NativeReminderResult> {
    setNativeReminderErrors((current) => {
      const next = { ...current }
      delete next[taskId]
      return next
    })

    let result: NativeReminderResult
    try {
      result = await command()
    } catch (error) {
      console.error('SHIVORA native reminder operation failed.', error)
      const message = error instanceof Error ? error.message : 'Android reminder operation failed.'
      setNativeReminderErrors((current) => ({ ...current, [taskId]: message }))
      return { available: nativeReminderSnapshot.available, ok: false, error: message }
    }

    if (!result.ok) {
      setNativeReminderErrors((current) => ({
        ...current,
        [taskId]: result.error ?? 'Android could not update this reminder.',
      }))
    } else {
      setNativeReminderErrors((current) => {
        const next = { ...current }
        delete next[taskId]
        return next
      })
    }

    setNativeReminderSnapshot((current) => ({
      ...current,
      available: result.available,
      notificationPermission: result.notificationPermission ?? current.notificationPermission,
      exactAlarmPermission: result.exactAlarmPermission ?? current.exactAlarmPermission,
      reminders: result.reminder
        ? [...current.reminders.filter((reminder) => reminder.id !== result.reminder?.id), result.reminder]
        : current.reminders,
    }))

    if (result.ok) {
      try {
        await refreshNativeReminders()
      } catch (error) {
        console.error('SHIVORA could not refresh native reminder status.', error)
        setNativeReminderSnapshot((current) => ({
          ...current,
          error: 'Android reminder status could not be refreshed.',
        }))
      }
    }
    return result
  }

  const finishIntro = useCallback(() => {
    try {
      localStorage.setItem(INTRO_KEY, 'true')
    } catch {
      // The intro can still be skipped when browser storage is unavailable.
    }
    setShowIntro(false)
  }, [])

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    function handlePreferenceChange(event: MediaQueryListEvent) {
      if (event.matches) finishIntro()
    }
    preference.addEventListener('change', handlePreferenceChange)
    return () => preference.removeEventListener('change', handlePreferenceChange)
  }, [finishIntro])

  useEffect(() => {
    if (!reducedMotion) return
    try {
      localStorage.setItem(INTRO_KEY, 'true')
    } catch {
      // Reduced-motion users still skip the intro when browser storage is unavailable.
    }
  }, [reducedMotion])

  useEffect(() => {
    if (!showIntro || reducedMotion) return
    introSkipRef.current?.focus()
    const timer = window.setTimeout(finishIntro, INTRO_DURATION)
    return () => window.clearTimeout(timer)
  }, [finishIntro, reducedMotion, showIntro])

  function choosePrompt(prompt: string) {
    voiceSubmissionGate.current.reset()
    setTalkDraft(prompt)
    setPipelineFeedback(null)
    setVoiceStatus(transcriptVoiceActionStatus(prompt))
    navigateToTab('Talk')
  }

  function updateTalkDraft(value: string) {
    if (value !== talkDraft) voiceSubmissionGate.current.reset()
    setTalkDraft(value)
    setVoiceStatus(value.trim() ? transcriptVoiceActionStatus(value) : readyVoiceActionStatus())
  }

  function submitTalkMessage(text: string) {
    if (!voiceSubmissionGate.current.claim()) return
    setVoiceStatus(interpretingVoiceActionStatus(text))
    setPipelineFeedback(null)

    interpretationTimer.current = window.setTimeout(() => {
      interpretationTimer.current = null
      try {
        const result = interpretVoiceTranscript(text, conversationContext)
        setVoiceStatus(voiceActionStatusForResult(text, result))

        if (result.kind === 'proposal') {
          setPendingPlan(result.plan)
          setConversationContext({})
          setPipelineFeedback(null)
          setTalkDraft('')
          navigateToTab('Everyday')
          return
        }

        if (result.kind === 'invalid') {
          setPipelineFeedback(result)
          return
        }

        setConversationContext(result.nextContext)
        setPipelineFeedback(result)
        if (result.kind === 'clarification' || result.kind === 'cancelled') setTalkDraft('')
      } catch (error) {
        console.error('SHIVORA could not interpret the submitted transcript.', error)
        setVoiceStatus({
          phase: 'failure',
          message: 'The request could not be interpreted. Your transcript is still available to edit and retry.',
          transcript: text,
        })
      }
    }, 0)
  }

  function cancelPlanningConversation() {
    setConversationContext({})
    setPipelineFeedback(null)
    setTalkDraft('')
    setVoiceStatus(readyVoiceActionStatus('Plan request cancelled. No tasks were saved.'))
  }

  function persistPlannerState(next: PlannerState): boolean {
    if (!plannerStore.ready) {
      setPlannerStore((current) => ({
        ...current,
        error: current.error ?? 'Saved task data is unavailable and was not overwritten.',
      }))
      return false
    }
    const saved = writePlannerState(next)
    if (!saved.ok) {
      setPlannerStore((current) => ({ ...current, error: saved.error }))
      return false
    }
    setPlannerStore({ data: next, error: null, ready: true })
    return true
  }

  function approvePlan(plan: DayPlan): boolean {
    if (!plannerStore.ready) {
      setVoiceStatus({
        phase: 'failure',
        message: 'Saved task storage is unavailable. The proposed action remains unsaved.',
        transcript: voiceStatus.transcript,
      })
      return false
    }
    const execution = approveVoicePlan(plan, plannerStore.data, (next) => {
      const saved = writePlannerState(next)
      return saved.error
    })

    if (execution.result.status !== 'succeeded') {
      setPlannerStore((current) => ({
        ...current,
        error: execution.result.error ?? 'The plan was not saved.',
      }))
      setVoiceStatus(voiceActionStatusForApproval(voiceStatus.transcript, execution.result))
      return false
    }

    setPlannerStore({ data: execution.state, error: null, ready: true })
    setVoiceStatus(voiceActionStatusForApproval(voiceStatus.transcript, execution.result))
    setPendingPlan(null)
    for (const task of plan.tasks) {
      const schedule = createReminderScheduleInput(task)
      if (schedule.input) {
        void runNativeReminderCommand(task.id, () => scheduleNativeReminder(task))
      } else if (plan.interpretation === 'Prepare reminder notes') {
        setNativeReminderErrors((current) => ({
          ...current,
          [task.id]: schedule.reason ?? 'This reminder could not be scheduled. Choose a future time and try again.',
        }))
      }
    }
    return true
  }

  function discardPendingPlan() {
    setPendingPlan(null)
    setVoiceStatus(readyVoiceActionStatus('Plan discarded. No tasks were saved.'))
  }

  function updateTask(
    taskId: string,
    updates: Partial<Pick<TaskRecord, 'title' | 'dueDate' | 'timeText' | 'timeQualifier' | 'timeNeedsClarification' | 'recurrence' | 'status'>>,
  ): boolean {
    if (!plannerStore.ready) return false
    const currentTask = plannerStore.data.tasks.find((task) => task.id === taskId)
    if (updates.title !== undefined && !updates.title.trim()) {
      setPlannerStore((current) => ({ ...current, error: 'A task title cannot be empty.' }))
      return false
    }
    if (!currentTask) {
      setPlannerStore((current) => ({ ...current, error: 'That task could not be found. Reload the plan and try again.' }))
      return false
    }
    const now = new Date().toISOString()
    const next: PlannerState = {
      ...plannerStore.data,
      tasks: plannerStore.data.tasks.map((task) => task.id === taskId
        ? { ...task, ...updates, title: updates.title?.trim() ?? task.title, updatedAt: now }
        : task),
    }
    if (!persistPlannerState(next)) return false

    const updatedTask = next.tasks.find((task) => task.id === taskId)
    if (!updatedTask || !nativeReminderSnapshot.available) return true
    const existingReminder = nativeReminderSnapshot.reminders.find((reminder) => reminder.id === taskId)
    if (updatedTask.status === 'completed') {
      if (existingReminder && existingReminder.status !== 'completed') {
        void runNativeReminderCommand(taskId, () => completeNativeReminder(taskId))
      }
      return true
    }

    const scheduleChanged = updates.dueDate !== undefined
      || updates.timeText !== undefined
      || updates.timeQualifier !== undefined
      || updates.timeNeedsClarification !== undefined
      || updates.recurrence !== undefined
    const titleChanged = updates.title !== undefined
    const restoredFromCompleted = currentTask.status === 'completed' && updatedTask.status === 'pending'
    if (scheduleChanged || titleChanged || restoredFromCompleted) {
      const schedule = createReminderScheduleInput(updatedTask)
      const shouldSchedule = !existingReminder
        ? scheduleChanged || restoredFromCompleted
        : existingReminder.status === 'scheduled'
          || scheduleChanged
          || restoredFromCompleted
          || (titleChanged && ['permission-blocked', 'needs-attention', 'cancelled'].includes(existingReminder.status))
      if (schedule.input && shouldSchedule) {
        const command = existingReminder ? updateNativeReminder : scheduleNativeReminder
        void runNativeReminderCommand(taskId, () => command(updatedTask))
      } else if (!schedule.input && existingReminder?.status === 'scheduled' && scheduleChanged) {
        void runNativeReminderCommand(taskId, () => cancelNativeReminder(taskId))
      }
    }
    return true
  }

  function deleteTask(taskId: string): boolean {
    if (!checkConfirmation({ type: 'delete_task', taskId }, true).allowed || !plannerStore.ready) return false
    if (!plannerStore.data.tasks.some((task) => task.id === taskId)) {
      setPlannerStore((current) => ({ ...current, error: 'That task could not be found. Reload the plan and try again.' }))
      return false
    }
    const next: PlannerState = {
      ...plannerStore.data,
      tasks: plannerStore.data.tasks.filter((task) => task.id !== taskId),
    }
    if (!persistPlannerState(next)) return false
    if (nativeReminderSnapshot.available && nativeReminderSnapshot.reminders.some((reminder) => reminder.id === taskId)) {
      void runNativeReminderCommand('__global', () => deleteNativeReminder(taskId))
    }
    return true
  }

  function saveMemory(content: string, memoryId?: string): boolean {
    if (!memoryStore.ready) return false
    const mutation = upsertMemory(memoryStore.data, content, memoryId)
    if ('error' in mutation) {
      setMemoryStore((current) => ({ ...current, error: mutation.error }))
      return false
    }

    const saved = writeMemories(mutation.memories)
    if (!saved.ok) {
      setMemoryStore((current) => ({ ...current, error: saved.error }))
      return false
    }
    setMemoryStore({ data: mutation.memories, error: null, ready: true })
    return true
  }

  function deleteMemory(memoryId: string): boolean {
    if (!checkConfirmation({ type: 'delete_memory', memoryId }, true).allowed || !memoryStore.ready) return false
    const mutation = removeMemory(memoryStore.data, memoryId)
    if ('error' in mutation) {
      setMemoryStore((current) => ({ ...current, error: mutation.error }))
      return false
    }
    const saved = writeMemories(mutation.memories)
    if (!saved.ok) {
      setMemoryStore((current) => ({ ...current, error: saved.error }))
      return false
    }
    setMemoryStore({ data: mutation.memories, error: null, ready: true })
    return true
  }

  function approveStudentStudyPlan(plan: StudentStudyPlan): boolean {
    if (!studentPlanStorageReady) return false
    const saved = writeApprovedStudentStudyPlan(plan)
    if (!saved.ok) {
      setStudentPlanStorageError(saved.error)
      return false
    }
    setStudentPlan(plan)
    setStudentPlanStorageError(null)
    return true
  }

  function approveProfessionalFinancePlan(plan: ProfessionalFinancePlan): boolean {
    if (!professionalFinanceStore.ready) return false
    const saved = writeApprovedProfessionalPlan(plan)
    if (!saved.ok) {
      setProfessionalFinanceStore((current) => ({ ...current, error: saved.error }))
      return false
    }
    setProfessionalFinanceStore({ plan, ready: true, error: null })
    return true
  }

  async function scheduleProfessionalBillReminder(reminder: FinanceReminderCandidate): Promise<NativeReminderResult> {
    const timestamp = new Date().toISOString()
    const task: TaskRecord = {
      id: reminder.id.replace(/[^a-zA-Z0-9_-]/g, '_'),
      planId: 'professional-finance',
      title: reminder.title,
      dueDate: reminder.dueDate,
      timeText: reminder.timeText,
      timeQualifier: 'by',
      timeNeedsClarification: false,
      status: 'pending',
      createdAt: timestamp,
      updatedAt: timestamp,
    }
    return runNativeReminderCommand(task.id, () => scheduleNativeReminder(task))
  }

  return (
    <>
      <main className="app-shell">
        <header className="app-header">
          <a
            className="app-brand"
            href="#home"
            onClick={(event) => {
              event.preventDefault()
              navigateToTab('Home')
            }}
          >
            SHIVORA<span>.</span>
          </a>

          <div className="header-presence">
            <span className="header-dot" aria-hidden="true" />
            <span>{persona}</span>
          </div>

          <NavbarMenu
            items={navigationItems}
            active={tab}
            onSelect={navigateToTab}
          />

        </header>

        <div className="app-content">
          <AnimatePresence mode="wait">
            {tab === 'Home' && (
              <HomeScreen
                persona={persona}
                onTalk={() => navigateToTab('Talk')}
                onPrompt={choosePrompt}
                onStudyPlanner={() => navigateToTab('Student Planner')}
                onProfessionalPlanner={() => navigateToTab('Professional Planner')}
                reducedMotion={reducedMotion}
                greeting={greeting}
              />
            )}

            {tab === 'Talk' && (
              <TalkScreen
                message={talkDraft}
                onMessageChange={updateTalkDraft}
                feedback={pipelineFeedback}
                workflowStatus={voiceStatus}
                onSubmitMessage={(value) => {
                  voiceSubmissionGate.current.reset()
                  setConversationContext({})
                  setPipelineFeedback(null)
                  submitTalkMessage(value)
                }}
                onCancelPlanning={cancelPlanningConversation}
                reducedMotion={reducedMotion}
              />
            )}

            {tab === 'Everyday' && (
              <EverydayScreen
                reducedMotion={reducedMotion}
                pendingPlan={pendingPlan}
                workflowStatus={voiceStatus}
                plannerState={plannerStore.data}
                plannerReady={plannerStore.ready}
                plannerError={plannerStore.error}
                nativeReminderSnapshot={nativeReminderSnapshot}
                nativeReminderErrors={nativeReminderErrors}
                onChangePlan={setPendingPlan}
                onApprovePlan={approvePlan}
                onDiscardPlan={discardPendingPlan}
                onUpdateTask={updateTask}
                onDeleteTask={deleteTask}
                onScheduleNativeReminder={(task) => {
                  void runNativeReminderCommand(task.id, () => scheduleNativeReminder(task))
                }}
                onCancelNativeReminder={(taskId) => {
                  void runNativeReminderCommand(taskId, () => cancelNativeReminder(taskId))
                }}
                onSnoozeNativeReminder={(taskId) => {
                  void runNativeReminderCommand(taskId, () => snoozeNativeReminder(taskId))
                }}
                onSetNativeReminderSpeech={(taskId, enabled) => {
                  void runNativeReminderCommand(taskId, () => setNativeReminderSpeech(taskId, enabled))
                }}
                onRequestNativeNotifications={() => {
                  void runNativeReminderCommand('__global', requestNativeNotificationPermission)
                }}
                onOpenNativeNotificationSettings={() => {
                  void runNativeReminderCommand('__global', openNativeNotificationSettings)
                }}
                onOpenNativeExactAlarmSettings={() => {
                  void runNativeReminderCommand('__global', openNativeExactAlarmSettings)
                }}
                onSubmitMessage={submitTalkMessage}
              />
            )}
            {tab === 'Student Planner' && (
              <StudentPlanner
                savedPlan={studentPlan}
                canPersist={studentPlanStorageReady}
                storageError={studentPlanStorageError}
                onApprove={approveStudentStudyPlan}
              />
            )}
            {tab === 'Professional Planner' && (
              <ProfessionalPlanner
                savedPlan={professionalFinanceStore.plan}
                canPersist={professionalFinanceStore.ready}
                storageError={professionalFinanceStore.error}
                reminderAvailable={nativeReminderSnapshot.available}
                onApprove={approveProfessionalFinancePlan}
                onScheduleReminder={scheduleProfessionalBillReminder}
              />
            )}
            {tab === 'Memory' && (
              <MemoryScreen
                reducedMotion={reducedMotion}
                memories={memoryStore.data}
                memoryReady={memoryStore.ready}
                memoryError={memoryStore.error}
                onSaveMemory={saveMemory}
                onDeleteMemory={deleteMemory}
              />
            )}

            {tab === 'Presence' && (
              <PresenceScreen
                persona={persona}
                onSelect={setPersona}
                reducedMotion={reducedMotion}
              />
            )}
          </AnimatePresence>
        </div>

        <FloatingDock items={navigationItems} active={tab} onSelect={navigateToTab} />
      </main>

      <AnimatePresence>
        {showIntro && !reducedMotion && (
          <motion.div
            className={`intro-screen ${reducedMotion ? 'reduced-motion' : ''}`}
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: reducedMotion ? 0 : 0.55 } }}
            role="dialog"
            aria-label="SHIVORA introduction"
            aria-modal="true"
            onKeyDown={(event) => {
              if (event.key === 'Escape') finishIntro()
              if (event.key === 'Tab') {
                event.preventDefault()
                introSkipRef.current?.focus()
              }
            }}
          >
            <WavyBackground className="intro-waves" reducedMotion={reducedMotion} />
            <div className="intro-content">
              <div className="intro-wordmark" aria-label="SHIVORA">
                {'SHIVORA'.split('').map((letter, index) => (
                  <motion.span
                    key={index}
                    initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: reducedMotion ? 0 : 0.12 + index * 0.055,
                      duration: reducedMotion ? 0 : 0.4,
                      ease: 'easeOut',
                    }}
                    aria-hidden="true"
                  >
                    {letter}
                  </motion.span>
                ))}
                <span className="intro-period">.</span>
              </div>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: reducedMotion ? 0 : 1.35, duration: 0.45 }}
              >
                PERSONAL INTELLIGENCE
              </motion.p>
            </div>
            <button ref={introSkipRef} className="intro-skip" onClick={finishIntro}>
              Skip introduction
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

export default App
