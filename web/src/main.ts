import { mount } from 'svelte'
import 'maplibre-gl/dist/maplibre-gl.css'
import './app.css'
import App from './App.svelte'
// PROTOTYPE — remove with src/prototype/ once a layout is chosen.
import PrototypeApp from './prototype/PrototypeApp.svelte'

const prototype = import.meta.env.DEV && ['prototype', 'variant'].some((k) => new URLSearchParams(location.search).has(k))

mount(prototype ? PrototypeApp : App, { target: document.getElementById('app')! })
