import { describe, it, expect } from 'vitest'
import { GhostFrameGameLogic } from '@games/ghost-frame/game.logic'
import {
  GhostFrameGameState,
  GhostFrameRole,
  createInitialGameState,
  distributeRoles,
  getRoleDistribution,
} from '@games/ghost-frame/game.state'
import { pickPairsFromGamesPlayed, toImagePair } from '@games/ghost-frame/pairs'
import { MAX_PLAYERS, MIN_PLAYERS } from '@games/ghost-frame/game.config'
import { GhostFrameGameUI } from '@games/ghost-frame/game.ui'

const logic = new GhostFrameGameLogic()
const pair = { id: 'paire-01', civil: '/a.png', impostor: '/b.png', label: 'Le chat' }

/** A game in the vote phase with the given roles, in order. */
function gameWith(roles: GhostFrameRole[]): GhostFrameGameState {
  let state = createInitialGameState()
  state.phase = 'config'
  state = logic.processMove(state, {
    type: 'SET_CONFIG',
    data: { playerCount: roles.length, rounds: 1, imagesByRound: [pair] },
  })
  state.players.forEach((player, index) => {
    player.role = roles[index]
    player.name = `J${index + 1}`
    player.cardConfigured = true
  })
  return logic.processMove(state, { type: 'START_GAME' })
}

function eliminate(state: GhostFrameGameState, index: number): GhostFrameGameState {
  const action = { type: 'ELIMINATE_PLAYER' as const, data: { playerId: `player-${index}` } }
  expect(logic.validateMove(state, action)).toBe(true)
  return logic.processMove(state, action)
}

function proceed(state: GhostFrameGameState): GhostFrameGameState {
  return logic.processMove(state, { type: 'CONTINUE_GAME' })
}

describe('role distribution', () => {
  it('deals every role for each supported table size', () => {
    for (let count = MIN_PLAYERS; count <= MAX_PLAYERS; count++) {
      const roles = distributeRoles(count)
      const { experts, novices, fantomes } = getRoleDistribution(count)
      expect(roles).toHaveLength(count)
      expect(roles.filter(r => r === 'civil')).toHaveLength(experts)
      expect(roles.filter(r => r === 'impostor')).toHaveLength(novices)
      expect(roles.filter(r => r === 'ghost-frame')).toHaveLength(fantomes)
    }
  })

  it('has no Fantôme below 5 players', () => {
    expect(getRoleDistribution(3).fantomes).toBe(0)
    expect(getRoleDistribution(4).fantomes).toBe(0)
    expect(getRoleDistribution(5).fantomes).toBe(1)
  })

  it('refuses a table outside the bounds', () => {
    const state = createInitialGameState()
    state.phase = 'config'
    const set = (playerCount: number) => logic.validateMove(state, {
      type: 'SET_CONFIG', data: { playerCount, imagesByRound: [pair] },
    })
    expect(set(MIN_PLAYERS - 1)).toBe(false)
    expect(set(MIN_PLAYERS)).toBe(true)
    expect(set(MAX_PLAYERS)).toBe(true)
    expect(set(MAX_PLAYERS + 1)).toBe(false)
  })
})

describe('victory and points', () => {
  it('Experts win once the Novice is out at 3 players, scoring the Novice count', () => {
    let state = gameWith(['civil', 'civil', 'impostor'])
    state = eliminate(state, 2)
    expect(state.phase).toBe('scores')
    expect(state.winner?.type).toBe('civils')
    expect(state.players.map(p => p.score)).toEqual([1, 1, 0])
  })

  it('the Fantôme wins by surviving to the last two', () => {
    let state = gameWith(['civil', 'civil', 'civil', 'impostor', 'ghost-frame'])
    state = proceed(eliminate(state, 0))
    state = proceed(eliminate(state, 1))
    state = eliminate(state, 2)
    expect(state.phase).toBe('scores')
    expect(state.winner?.type).toBe('ghost-frame')
    // One point per player eliminated before the end.
    expect(state.players[4].score).toBe(3)
  })

  it('an eliminated Fantôme gets a guess, then the table decides', () => {
    let state = gameWith(['civil', 'civil', 'civil', 'impostor', 'ghost-frame'])
    state = eliminate(state, 4)
    expect(state.phase).toBe('elimination')
    expect(state.gameData.guessPhase.isActive).toBe(true)
    expect(logic.validateMove(state, { type: 'CONTINUE_GAME' })).toBe(false)

    state = logic.processMove(state, { type: 'SUBMIT_GUESS', data: { guessWord: 'un chat' } })
    expect(state.gameData.guessPhase.needsValidation).toBe(true)
    expect(state.phase).toBe('game')

    state = eliminate(state, 3)
    expect(state.phase).toBe('scores')
    expect(state.winner?.type).toBe('civils')

    state = logic.processMove(state, { type: 'REJECT_GUESS_COLLECTIVE' })
    expect(state.gameData.guessPhase.needsValidation).toBe(false)
    expect(state.winner?.type).toBe('civils')
  })

  it('Novices win when every Expert and the Fantôme are out', () => {
    let state = gameWith(['civil', 'civil', 'impostor', 'impostor'])
    state = proceed(eliminate(state, 0))
    state = eliminate(state, 1)
    expect(state.winner?.type).toBe('impostors')
    expect(state.players[2].score).toBe(2)
  })

  it('a next round keeps names and scores and deals cards again', () => {
    let state = gameWith(['civil', 'civil', 'impostor'])
    state.config.rounds = 2
    state.gameData.imagesByRound = [pair, { ...pair, id: 'paire-02' }]
    state = eliminate(state, 2)
    state = logic.processMove(state, { type: 'NEXT_ROUND' })
    expect(state.phase).toBe('setup')
    expect(state.config.currentRound).toBe(2)
    expect(state.gameData.currentImages?.id).toBe('paire-02')
    expect(state.players.map(p => p.name)).toEqual(['J1', 'J2', 'J3'])
    expect(state.players.map(p => p.score)).toEqual([1, 1, 0])
    expect(state.players.every(p => !p.cardConfigured && !p.isEliminated)).toBe(true)
  })
})

describe('the game ends when two players are left', () => {
  it('an Expert and a Novice left: the Novice wins at once, with the usual points', () => {
    let state = gameWith(['civil', 'civil', 'impostor'])
    state = eliminate(state, 0)
    expect(state.phase).toBe('scores')
    expect(state.winner).toEqual({ type: 'impostors', survivors: ['player-2'] })
    // Each Novice scores the number of Experts in the game.
    expect(state.players.map(p => p.score)).toEqual([0, 0, 2])
  })

  it('no vote is offered between the last two', () => {
    let state = gameWith(['civil', 'civil', 'civil', 'impostor'])
    state = proceed(eliminate(state, 0))
    state = eliminate(state, 1)
    expect(state.phase).toBe('scores')
    expect(state.winner?.type).toBe('impostors')
    expect(logic.validateMove(state, { type: 'ELIMINATE_PLAYER', data: { playerId: 'player-2' } })).toBe(false)
  })

  it('with two Novices dealt, the eliminated Novice also scores when the other wins', () => {
    let state = gameWith(['civil', 'civil', 'civil', 'civil', 'civil', 'impostor', 'impostor', 'ghost-frame'])
    for (const index of [5, 7]) {
      state = eliminate(state, index)
      if (state.gameData.guessPhase.isActive) {
        state = logic.processMove(state, { type: 'SUBMIT_GUESS', data: { guessWord: 'un chien' } })
      } else {
        state = proceed(state)
      }
    }
    for (const index of [0, 1, 2]) state = proceed(eliminate(state, index))
    expect(state.phase).toBe('game')
    state = eliminate(state, 3)
    expect(state.phase).toBe('scores')
    expect(state.winner).toEqual({ type: 'impostors', survivors: ['player-6'] })
    expect(state.players[5].score).toBe(5)
    expect(state.players[6].score).toBe(5)
  })

  it('the Fantôme voted out leaving an Expert and a Novice still guesses; a rejected guess gives the Novice the win', () => {
    let state = gameWith(['civil', 'civil', 'civil', 'impostor', 'ghost-frame'])
    state = proceed(eliminate(state, 0))
    state = proceed(eliminate(state, 1))
    state = eliminate(state, 4)
    expect(state.gameData.guessPhase.isActive).toBe(true)
    state = logic.processMove(state, { type: 'SUBMIT_GUESS', data: { guessWord: 'un chat' } })
    expect(state.phase).toBe('scores')
    expect(state.winner?.type).toBe('impostors')
    expect(state.gameData.guessPhase.needsValidation).toBe(true)

    state = logic.processMove(state, { type: 'REJECT_GUESS_COLLECTIVE' })
    expect(state.winner?.type).toBe('impostors')
    // Novice: 3 Experts. Fantôme: 2 players out before him.
    expect(state.players.map(p => p.score)).toEqual([0, 0, 0, 3, 2])
  })

  it('an accepted guess still gives the Fantôme the win over the surviving Novice', () => {
    let state = gameWith(['civil', 'civil', 'civil', 'impostor', 'ghost-frame'])
    state = proceed(eliminate(state, 0))
    state = proceed(eliminate(state, 1))
    state = eliminate(state, 4)
    state = logic.processMove(state, { type: 'SUBMIT_GUESS', data: { guessWord: 'un chat' } })
    state = logic.processMove(state, { type: 'ACCEPT_GUESS_COLLECTIVE' })
    expect(state.winner?.type).toBe('ghost-frame')
    expect(state.players.map(p => p.score)).toEqual([0, 0, 0, 0, 4])
  })

  it('the Fantôme left with a Novice wins, he comes first', () => {
    let state = gameWith(['civil', 'civil', 'civil', 'impostor', 'ghost-frame'])
    state = proceed(eliminate(state, 0))
    state = proceed(eliminate(state, 1))
    state = eliminate(state, 2)
    expect(state.winner).toEqual({ type: 'ghost-frame', survivors: ['player-4'] })
  })
})

describe('the Fantôme guess decided at the end', () => {
  /** 5 players, the Fantôme (J5) is voted out first, guesses, then the Novice (J4) goes. */
  function decidedGame(): GhostFrameGameState {
    let state = gameWith(['civil', 'civil', 'civil', 'impostor', 'ghost-frame'])
    state = eliminate(state, 4)
    state = logic.processMove(state, { type: 'SUBMIT_GUESS', data: { guessWord: 'un chat' } })
    state = eliminate(state, 3)
    expect(state.gameData.guessPhase.needsValidation).toBe(true)
    return state
  }

  it('shows the pair label as the Experts scene', () => {
    expect(decidedGame().gameData.guessPhase.secretWord).toBe('Le chat')
  })

  it('an accepted guess gives the round to the Fantôme and recounts the points', () => {
    let state = decidedGame()
    expect(state.players.map(p => p.score)).toEqual([1, 1, 1, 0, 0])
    state = logic.processMove(state, { type: 'ACCEPT_GUESS_COLLECTIVE' })
    expect(state.winner?.type).toBe('ghost-frame')
    // Nobody was out before the Fantôme: 0 + 2 for the guess. The Experts lose their win.
    expect(state.players.map(p => p.score)).toEqual([0, 0, 0, 0, 2])
  })

  it('the scores screen names the Experts scene next to the guess', () => {
    const screen = new GhostFrameGameUI().renderGameBoard(decidedGame())
    expect(screen.querySelector('[data-experts-scene]')?.textContent).toBe('Le chat')
    expect(screen.querySelector('#accept-guess-btn')).not.toBeNull()
  })

  it('a rejected guess keeps the Experts win and its points', () => {
    let state = decidedGame()
    state = logic.processMove(state, { type: 'REJECT_GUESS_COLLECTIVE' })
    expect(state.winner?.type).toBe('civils')
    expect(state.players.map(p => p.score)).toEqual([1, 1, 1, 0, 0])
  })

  it('an accepted guess keeps the points of earlier rounds', () => {
    let state = decidedGame()
    state.players.forEach(p => { p.score = (p.score ?? 0) + 10 })
    state.gameData.roundPoints = Object.fromEntries(state.players.map(p => [p.id, p.role === 'civil' ? 1 : 0]))
    state = logic.processMove(state, { type: 'ACCEPT_GUESS_COLLECTIVE' })
    expect(state.players.map(p => p.score)).toEqual([10, 10, 10, 10, 12])
  })
})

describe('pairs', () => {
  const entries = [
    { id: 'paire-01', images: ['P01A.jpg', 'P01B.jpg'] },
    { id: 'paire-02', images: ['P02A.jpg', 'P02B.jpg'] },
    { id: 'paire-03', images: ['P03A.jpg', 'P03B.jpg'] },
  ]

  it('builds served URLs and draws which image the Experts get', () => {
    expect(toImagePair(entries[0], () => 0.9)).toEqual({
      id: 'paire-01', civil: '/playing-pairs/paire-01/P01A.jpg', impostor: '/playing-pairs/paire-01/P01B.jpg',
    })
    expect(toImagePair(entries[0], () => 0.1).civil).toBe('/playing-pairs/paire-01/P01B.jpg')
  })

  it('skips the pairs already played and wraps past the last one', () => {
    expect(pickPairsFromGamesPlayed(entries, 0, 1).map(p => p.id)).toEqual(['paire-01'])
    expect(pickPairsFromGamesPlayed(entries, 2, 3).map(p => p.id)).toEqual(['paire-03', 'paire-01', 'paire-02'])
    expect(pickPairsFromGamesPlayed(entries, 7, 1).map(p => p.id)).toEqual(['paire-02'])
    expect(pickPairsFromGamesPlayed([], 0, 2)).toEqual([])
  })
})

describe('player names are shown as text', () => {
  it('a name with HTML characters is displayed as typed and adds no element', () => {
    const state = gameWith(['civil', 'civil', 'impostor'])
    state.players[0].name = '<b>Zoé</b> & "Léa"'
    state.gameData.firstPlayer = state.players[0].name
    const screen = new GhostFrameGameUI().renderGameBoard(state)
    expect(screen.querySelector('b')).toBeNull()
    const names = [...screen.querySelectorAll('.game-card-name')].map(n => n.textContent)
    expect(names[0]).toBe('<b>Zoé</b> & "Léa"')
  })
})

describe('AI images are labelled as parody', () => {
  it('the home screen says every image is AI-generated parody', () => {
    const state = createInitialGameState()
    state.phase = 'home'
    const notice = new GhostFrameGameUI().renderGameBoard(state).querySelector('[data-ai-notice]')
    expect(notice?.textContent).toMatch(/générées par IA/)
    expect(notice?.textContent).toMatch(/parodi/)
  })

  it('both images of the scores recap carry the badge', () => {
    let state = gameWith(['civil', 'civil', 'impostor'])
    state = eliminate(state, 2)
    const screen = new GhostFrameGameUI().renderGameBoard(state)
    const badges = [...screen.querySelectorAll('[data-ai-badge]')].map(b => b.textContent?.trim())
    expect(badges).toEqual(['IA · parodie', 'IA · parodie'])
  })
})
