import { createApp } from "vue"
import { createPinia } from "pinia"
import App from "./App.vue"

const app = createApp(App)
const pinia = createPinia()

// 注册 Pinia
app.use(pinia)

// 挂载应用
app.mount('#app')