# 🤖 WhatsApp AI Agent – Atendimento & Agendamento para PMEs

Um agente inteligente autônomo e modular para atendimento comercial e agendamento automático no WhatsApp, desenhado especificamente para clínicas, consultórios, barbearias e prestadores de serviços locais.

---

## 🌟 Principais Recursos

- **Atendimento 24/7:** Responde imediatamente dúvidas sobre catálogo de serviços, preços, endereço e formas de pagamento.
- **Agendamento Inteligente sem Conflitos:** Consulta horários de funcionamento, verifica slots ocupados no banco de dados SQLite e realiza agendamentos atômicos sem sobreposição de horários.
- **Cancelamento e Reagendamento:** Permite ao cliente desmarcar ou consultar seus agendamentos diretamente pelo chat.
- **Multi-Nicho Instantâneo:** Já vem com 3 perfis prontos para uso:
  - 🦷 **Clínica Odontológica** (`config/business_profiles/clinica_odontologica.json`)
  - 💆‍♀️ **Clínica de Estética** (`config/business_profiles/clinica_estetica.json`)
  - 💈 **Barbearia Premium** (`config/business_profiles/barbearia_premium.json`)
- **Simulador Interativo CLI:** Permite testar e demonstrar o agente ao vivo no terminal sem precisar de QR code ou API conectada.
- **Webhook Unificado:** Compatível com **Evolution API**, **Z-API** e **Meta WhatsApp Cloud API**.
- **Kit Comercial Completo:** Inclui roteiro de abordagem, scripts de mensagens e modelo de proposta comercial pronta para você fechar contratos de R$ 800 a R$ 1.500 setup + R$ 250/mês.

---

## 📁 Estrutura do Projeto

```text
whatsapp-ai-agent/
├── package.json                   # Metadados e scripts de execução
├── config/
│   └── business_profiles/         # Perfis configuráveis de clientes/nichos
│       ├── clinica_odontologica.json
│       ├── clinica_estetica.json
│       └── barbearia_premium.json
├── src/
│   ├── db.js                      # Banco de dados SQLite nativo (node:sqlite)
│   ├── scheduler.js               # Gestão de horários e regras de disponibilidade
│   ├── ai_engine.js               # Motor conversacional e interpretação de intenções
│   ├── webhook_handler.js         # Normalizador de mensagens do WhatsApp
│   ├── server.js                  # Servidor HTTP nativo com endpoints REST
│   └── simulator.js               # Simulador interativo de WhatsApp no terminal
├── sales_kit/                     # Material para prospecção e fechamento de clientes
│   ├── ROTEIRO_DE_VENDAS.md       # Método passo a passo de 7 dias
│   ├── MENSAGENS_ABORDAGEM.md     # 4 modelos de mensagens para copiar e colar
│   └── PROPOSTA_COMERCIAL.md      # Modelo de contrato e proposta de serviço
└── test/
    └── full_flow.test.js          # Suite de testes automatizados ponta a ponta
```

---

## 🚀 Como Executar

### 1. Testar no Simulador Interativo (Ideal para Demonstrações)
Para conversar com o bot em tempo real simulando uma conversa de WhatsApp:

```bash
# Iniciar com o perfil padrão (Clínica Odontológica)
npm run simulate

# Ou alternar para outro nicho:
PROFILE=clinica_estetica npm run simulate
PROFILE=barbearia_premium npm run simulate
```

### 2. Iniciar o Servidor de Webhook
Para receber mensagens reais de APIs de WhatsApp:

```bash
npm start
```
O servidor iniciará em `http://localhost:3000`:
- **Webhook:** `POST http://localhost:3000/webhook`
- **Healthcheck:** `GET http://localhost:3000/health`
- **Agendamentos:** `GET http://localhost:3000/appointments?date=YYYY-MM-DD`

### 3. Rodar a Bateria de Testes Automatizados
Para verificar a integridade de todas as regras de negócio:

```bash
npm test
```

---

## 💼 Como Vender esta Solução
Consulte a pasta `sales_kit/` para acessar:
1. `ROTEIRO_DE_VENDAS.md`: Passo a passo para conseguir os primeiros clientes pelo Google Maps.
2. `MENSAGENS_ABORDAGEM.md`: Scripts de WhatsApp que convertem donos de pequenos negócios.
3. `PROPOSTA_COMERCIAL.md`: Modelo pronto com valores sugeridos (R$ 1.200 setup + R$ 250/mês).

---

## 📄 Licença
Distribuído sob a licença MIT. Criado por Artur Arrais.
