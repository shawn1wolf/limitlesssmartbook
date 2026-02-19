import * as ecs from '@8thwall/ecs'

// Map Image Target names (exactly as in Studio)
const NAME_TO_KEY = {
  'Wolf Logo': 'wolfLogoAudio',
  'Print': 'printAudio',
  'Wolfiniti': 'wolfinitiAudio',
  'GOTB': 'gotbAudio',
  'LWO': 'lwoAudio',
  'WolfOnes': 'wolfOnesAudio',
} as const
type AudioKey = typeof NAME_TO_KEY[keyof typeof NAME_TO_KEY]

ecs.registerComponent({
  name: 'image-audio-router',
  schema: {
    wolfLogoAudio: ecs.eid,
    printAudio: ecs.eid,
    wolfinitiAudio: ecs.eid,
    gotbAudio: ecs.eid,
    lwoAudio: ecs.eid,
    wolfOnesAudio: ecs.eid,
  },

  add: (world, component) => {
    const s = component.schemaAttribute.get(component.eid) as Record<AudioKey, bigint | undefined>

    const pause = (eid?: bigint) => {
      if (!eid || !ecs.Audio.has(world, eid)) return
      ecs.Audio.mutate(world, eid, (a) => {
        a.paused = true; return false
      })
    }
    const play = (eid?: bigint) => {
      if (!eid || !ecs.Audio.has(world, eid)) return
      ecs.Audio.mutate(world, eid, (a) => {
        a.paused = false; return false
      })
    }
    const pauseAll = () => {
      pause(s.wolfLogoAudio)
      pause(s.printAudio)
      pause(s.wolfinitiAudio)
      pause(s.gotbAudio)
      pause(s.lwoAudio)
      pause(s.wolfOnesAudio)
    }

    // Start with everything paused
    pauseAll()

    // Track the one that's currently playing (by key)
    let currentKey: AudioKey | null = null

    // Helper to add/remove global listeners (keeps TS happy)
    const addGlobal = (evt: string, fn: (e: any) => void) => (world.events.addListener as any)(world.events.globalId as any, evt as any, fn as any)
    const removeGlobal = (evt: string, fn: (e: any) => void) => (world.events.removeListener as any)(world.events.globalId as any, evt as any, fn as any)

    // Unlock audio on first tap, then immediately force-pause everything again
    const unlockOnce = () => {
      world.audio.play()  // unlock audio context
      pauseAll()          // <- in case anything started on unlock, stop it now
      removeGlobal(ecs.input.SCREEN_TOUCH_START as unknown as string, unlockOnce as any)
    }
    addGlobal(ecs.input.SCREEN_TOUCH_START as unknown as string, unlockOnce as any)

    // Found target -> pause others; play only that target's clip
    const onFound = (e: { name: string }) => {
      const key = (NAME_TO_KEY as any)[e.name] as AudioKey | undefined

      // Always pause all first (defensive, also covers unknown names)
      pauseAll()

      if (!key) {
        currentKey = null
        return
      }
      if (currentKey === key) return  // already playing this one

      currentKey = key
      const eid = s[key]
      play(eid)
    }

    // Lost target -> if it was the current one, pause it
    const onLost = (e: { name: string }) => {
      const key = (NAME_TO_KEY as any)[e.name] as AudioKey | undefined
      if (!key) return
      const eid = s[key]
      pause(eid)
      if (currentKey === key) currentKey = null
    }

    addGlobal('reality.imagefound', onFound)
    addGlobal('reality.imagelost', onLost)

    ;(component as any)._listeners = {onFound, onLost, unlockOnce, addGlobal, removeGlobal}
  },

  remove: (world, component) => {
    const L = (component as any)._listeners
    if (!L) return
    L.removeGlobal('reality.imagefound', L.onFound)
    L.removeGlobal('reality.imagelost', L.onLost)
    L.removeGlobal(ecs.input.SCREEN_TOUCH_START as unknown as string, L.unlockOnce)
  },
})
