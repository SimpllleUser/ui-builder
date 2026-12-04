export const SAMPLE_CODE = `const price = ref(45)
const cart = reactive({ qty: 2, items: ['Keyboard'] })
const total = computed(() => price.value * cart.qty)

watch(total, value => console.log('total змінився:', value))

cart.qty++
cart.items.push('Mouse')

const label = cart.items.join(', ').toUpperCase()
total.value
`
