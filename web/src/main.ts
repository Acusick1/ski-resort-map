import { mount } from 'svelte'
import 'maplibre-gl/dist/maplibre-gl.css'
import './app.css'
import App from './App.svelte'
import PrototypeApp from './prototype/PrototypeApp.svelte'

// PROTOTYPE: ?variant=A|B|C shows a sidebar layout prototype; without it, the current app.
const prototype = import.meta.env.DEV && new URLSearchParams(location.search).has('variant')

mount(prototype ? PrototypeApp : App, { target: document.getElementById('app')! })
