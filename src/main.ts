import { createApp } from 'vue'
import { createPinia } from 'pinia'
import Neutralino from '@neutralinojs/lib'

import App from './App.vue'
import router from './router'

if (typeof (globalThis as { NL_MODE?: string }).NL_MODE === 'string') {
  Neutralino.init()
}

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')
