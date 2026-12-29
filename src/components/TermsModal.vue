<script setup lang="ts">
import { tr } from '@/i18n'
import { nextTick, onMounted, ref } from 'vue'
import { useDialogFocus } from '@/composables/useDialogFocus'
import UiButton from './ui/UiButton.vue'

const emit = defineEmits<{
  close: []
  read: []
}>()

const bodyRef = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
useDialogFocus(panel, () => emit('close'))
// Só permite aceitar depois de ler até ao fim.
const reachedEnd = ref(false)
// Progresso de leitura (0–100) para a barra no topo.
const progress = ref(0)

function markRead() {
  if (reachedEnd.value) return
  reachedEnd.value = true
  // Desbloqueia a checkbox da página, mesmo que o modal seja fechado sem aceitar.
  emit('read')
}

function checkScroll() {
  const el = bodyRef.value
  if (!el) return
  const max = el.scrollHeight - el.clientHeight
  progress.value = max <= 0 ? 100 : Math.min(100, Math.round((el.scrollTop / max) * 100))
  // tolerância de 24px para o fundo
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
    markRead()
  }
}

onMounted(async () => {
  await nextTick()
  const el = bodyRef.value
  // Se o conteúdo couber sem scroll, considera-se lido.
  if (el && el.scrollHeight <= el.clientHeight + 24) {
    progress.value = 100
    markRead()
  }
})
</script>

<template>
  <div class="modal-overlay" @click.self="emit('close')">
    <div ref="panel" tabindex="-1" class="modal" role="dialog" aria-modal="true" aria-labelledby="terms-title">
      <div class="modal-header">
        <h2 id="terms-title" class="modal-title">{{ tr('Termos e Condições') }}</h2>
        <button type="button" class="modal-close" :aria-label="tr('Fechar')" @click="emit('close')">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" x2="6" y1="6" y2="18"/><line x1="6" x2="18" y1="6" y2="18"/></svg>
        </button>
      </div>

      <div class="read-progress" aria-hidden="true">
        <div class="read-progress-fill" :style="{ width: progress + '%' }"></div>
      </div>

      <div ref="bodyRef" tabindex="0" class="modal-body terms-body" @scroll="checkScroll">
        <p class="terms-updated">{{ tr('Última atualização: 28 de dezembro de 2026') }}</p>

        <h3>{{ tr('1. Identificação e aceitação') }}</h3>
        <p>{{ tr('A FinoraFlow é uma aplicação de gestão de finanças pessoais, operada por Roberto Fernandes, NIF:252905326, contactável em global@finoraflow.com ("FinoraFlow", "nós"). Ao criar uma conta e ao assinalar "Li e aceito os Termos e Condições", declara que leu, compreendeu e aceita estes Termos. Se não concordar, não deve criar conta nem utilizar o serviço.') }}</p>

        <h3>{{ tr('2. Descrição do serviço') }}</h3>
        <p>{{ tr('A FinoraFlow permite registar contas e saldos, movimentos (receitas, despesas e transferências), movimentos recorrentes, objetivos de poupança, orçamentos mensais e relatórios, de forma individual ou partilhada em casal. O serviço é uma ferramenta de organização e acompanhamento — não executa pagamentos nem movimenta dinheiro real.') }}</p>

        <h3>{{ tr('3. Idade mínima') }}</h3>
        <p>{{ tr('Tem de ter, no mínimo, 16 anos para usar a FinoraFlow. Entre os 16 e os 18 anos, a utilização pressupõe o consentimento dos seus pais ou representantes legais.') }}</p>

        <h3>{{ tr('4. Conta de utilizador') }}</h3>
        <p>{{ tr('Para usar o serviço cria uma conta com email e palavra-passe. É responsável por manter as suas credenciais confidenciais e por toda a atividade realizada na sua conta. Deve confirmar o seu email para ativar a conta e notificar-nos de imediato em caso de uso não autorizado.') }}</p>

        <h3>{{ tr('5. Utilização aceitável') }}</h3>
        <p>{{ tr('Compromete-se a não: (a) usar o serviço para fins ilegais ou fraudulentos; (b) tentar aceder a contas ou dados de terceiros sem autorização; (c) interferir com a segurança ou o funcionamento do serviço; (d) fazer engenharia inversa, copiar ou revender o serviço; (e) introduzir software malicioso.') }}</p>

        <h3>{{ tr('6. Inserção manual de dados (sem ligação bancária)') }}</h3>
        <p>{{ tr('A FinoraFlow não se liga às suas contas bancárias nem acede a dados bancários através de Open Banking. Todos os saldos e movimentos são introduzidos manualmente por si. A exatidão dos dados — e das análises e relatórios deles derivados — depende da informação que insere.') }}</p>

        <h3>{{ tr('7. Não constitui aconselhamento financeiro') }}</h3>
        <p>{{ tr('A FinoraFlow é uma ferramenta de organização pessoal e não presta aconselhamento financeiro, fiscal, de investimento ou jurídico. Os valores, gráficos, objetivos e projeções têm fins meramente informativos. As decisões financeiras que tome são da sua exclusiva responsabilidade.') }}</p>

        <h3>{{ tr('8. Planos e subscrições') }}</h3>
        <p>{{ tr('A FinoraFlow oferece um plano gratuito (Free) e planos pagos (Pro e Couple) com funcionalidades adicionais. Os planos pagos são cobrados de forma recorrente (mensal ou anual) e renovam automaticamente por períodos iguais até serem cancelados. Os pagamentos são processados por um fornecedor externo de pagamentos seguro; a FinoraFlow não armazena os dados completos do seu cartão. A subscrição pertence a quem a paga, e só essa pessoa a pode gerir. Pode cancelar a qualquer momento na página da subscrição; o cancelamento evita a renovação seguinte e mantém o acesso até ao fim do período já pago, sem reembolso desse período, salvo o disposto nos pontos 9 e 10 e os direitos que a lei lhe reconheça. As subscrições não são produtos financeiros, investimentos nem serviços regulados.') }}</p>

        <h3>{{ tr('9. Direito de livre resolução (14 dias)') }}</h3>
        <p>{{ tr('Se subscrever um plano pago enquanto consumidor, pode desistir no prazo de 14 dias a contar do dia seguinte ao da subscrição, sem indicar o motivo e sem custos. Para isso, use o botão "Desistir da subscrição" na página da subscrição ou envie uma declaração clara para global@finoraflow.com antes de o prazo terminar. Confirmamos a receção por email, o plano termina de imediato e devolvemos tudo o que pagou por essa subscrição, no prazo máximo de 14 dias e pelo mesmo meio de pagamento. O serviço fica disponível logo após a subscrição, mas não descontamos os dias em que o usou. Este direito existe em cada nova subscrição e não se aplica a renovações nem a mudanças de plano.') }}</p>

        <h3>{{ tr('10. Partilha em casal (plano Couple)') }}</h3>
        <p>{{ tr('No plano Couple, dois membros partilham o mesmo agregado e têm acesso aos mesmos dados financeiros. A atribuição de movimentos a um responsável serve fins de organização e não de privacidade: ambos os membros podem ver toda a informação do agregado. Ao convidar outra pessoa, confirma que tem autorização para partilhar essa informação com ela. Qualquer membro pode sair a qualquer momento: a subscrição mantém-se com quem a paga e a outra pessoa passa ao plano Free; quem sai recebe um agregado novo e vazio, e o histórico partilhado fica com quem permanece. Se o plano Couple terminar ou for trocado por outro, a partilha acaba: o histórico fica com quem paga a subscrição e a outra pessoa passa para um agregado novo e vazio, no plano Free. Se já tiver uma subscrição paga e aceitar um convite para um agregado, a sua subscrição é cancelada e devolvemos-lhe a parte correspondente ao período ainda não usado.') }}</p>

        <h3>{{ tr('11. Proteção de dados (RGPD)') }}</h3>
        <p>{{ tr('Tratamos os seus dados pessoais de acordo com o RGPD e a legislação aplicável, apenas para prestar e melhorar o serviço. Os dados são alojados em infraestrutura de prestadores que cumprem requisitos de segurança adequados. O tratamento detalhado dos seus dados é descrito na nossa Política de Privacidade.') }}</p>

        <h3>{{ tr('12. Propriedade dos seus dados') }}</h3>
        <p>{{ tr('Os dados financeiros que introduz são seus. Pode pedir a exportação ou a eliminação dos seus dados e da sua conta a qualquer momento, contactando-nos em global@finoraflow.com. A eliminação remove os seus dados pessoais e financeiros associados, salvo quando a lei exigir a sua conservação.') }}</p>

        <h3>{{ tr('13. Propriedade intelectual') }}</h3>
        <p>{{ tr('O serviço, incluindo o código, o design, a marca "FinoraFlow", textos e demais conteúdos, é propriedade da FinoraFlow e está protegido por direitos de propriedade intelectual. Não adquire quaisquer direitos sobre o serviço além do direito de o utilizar nos termos aqui previstos.') }}</p>

        <h3>{{ tr('14. Serviços de terceiros') }}</h3>
        <p>{{ tr('A FinoraFlow apoia-se em prestadores terceiros para funcionar — por exemplo, alojamento e base de dados, envio de emails transacionais, processamento de pagamentos e apresentação de logótipos de marcas e instituições. Estes prestadores têm os seus próprios termos e políticas. Não somos responsáveis por serviços de terceiros fora do nosso controlo.') }}</p>

        <h3>{{ tr('15. Limitação de responsabilidade') }}</h3>
        <p>{{ tr('O serviço é prestado "tal como está" e "conforme disponível", sem garantias de que estará isento de erros ou sempre disponível. Na medida máxima permitida por lei, a FinoraFlow não é responsável por perdas ou danos resultantes de decisões tomadas com base na informação do serviço, de imprecisões nos dados que introduziu, ou de indisponibilidades do serviço.') }}</p>

        <h3>{{ tr('16. Suspensão e cancelamento') }}</h3>
        <p>{{ tr('Pode cancelar a sua conta a qualquer momento. Podemos suspender ou encerrar contas que violem estes Termos, que envolvam fraude ou uso indevido, ou quando exigido por lei.') }}</p>

        <h3>{{ tr('17. Alterações aos Termos') }}</h3>
        <p>{{ tr('Podemos atualizar estes Termos. Em caso de alterações materiais, notificamo-lo por email ou na aplicação com antecedência razoável. A continuação da utilização após a entrada em vigor das alterações implica a sua aceitação.') }}</p>

        <h3>{{ tr('18. Lei aplicável e resolução de litígios') }}</h3>
        <p>{{ tr('Estes Termos regem-se pela lei portuguesa. Em caso de litígio de consumo, pode recorrer às entidades de resolução alternativa de litígios de consumo competentes. Mantém-se o direito de recurso aos tribunais portugueses.') }}</p>

        <h3>{{ tr('19. Disposições gerais') }}</h3>
        <p>{{ tr('Se alguma cláusula destes Termos for considerada inválida, as restantes mantêm-se em vigor. A não exigência de um direito não constitui renúncia ao mesmo.') }}</p>

        <h3>{{ tr('20. Contactos') }}</h3>
        <p>{{ tr('Para qualquer questão sobre estes Termos, contacte-nos através de global@finoraflow.com.') }}</p>

        <p class="terms-end">{{ tr('— Fim dos Termos e Condições —') }}</p>
      </div>

      <div class="modal-footer">
        <p v-if="!reachedEnd" class="terms-hint">{{ tr('Leia os termos até ao fim para continuar.') }}</p>
        <UiButton block :disabled="!reachedEnd" @click="emit('close')">{{ tr('Li e compreendi') }}</UiButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Mesmo aspeto do BaseModal (que não é usado aqui porque o corpo precisa de um ref para o
   gate de leitura até ao fim). */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  background: var(--color-modal-overlay);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  animation: legal-fade 160ms ease-out;
}

.modal {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 640px;
  max-height: calc(100vh - 2rem);
  max-height: calc(100dvh - 2rem);
  background: var(--color-surface);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
  animation: legal-in 160ms cubic-bezier(0.4, 0, 0.2, 1);
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-5) var(--space-5) var(--space-4);
  flex-shrink: 0;
}
.modal-title {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
  line-height: 1.35;
  color: var(--color-text-strong);
}
.modal-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  margin-right: -6px;
  padding: 0;
  flex-shrink: 0;
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}
.modal-close:hover {
  background: var(--color-surface-muted);
  color: var(--color-text-strong);
}
.modal-close:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}

/* Barra de progresso de leitura (encostada ao topo do corpo) */
.read-progress {
  flex-shrink: 0;
  height: 2px;
  background: var(--color-border-subtle);
  overflow: hidden;
}
.read-progress-fill {
  height: 100%;
  width: 0;
  background: var(--color-primary-text);
  transition: width 0.12s linear;
}

.modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--space-4) var(--space-5) var(--space-5);
}

.terms-body {
  font-size: var(--text-base);
  line-height: 1.65;
  color: var(--color-text-secondary);
}
.terms-body strong {
  color: var(--color-text-strong);
}
.terms-updated {
  margin: 0 0 var(--space-4);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.terms-body h3 {
  margin: var(--space-5) 0 6px;
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.terms-body p {
  margin: 0 0 var(--space-3);
}
.terms-body .terms-end {
  margin: var(--space-6) 0 var(--space-2);
  text-align: center;
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-subtle);
}

.modal-footer {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-2);
  padding: var(--space-4) var(--space-5);
  border-top: 1px solid var(--color-border-subtle);
  flex-shrink: 0;
}
.terms-hint {
  margin: 0;
  font-size: var(--text-xs);
  text-align: center;
  color: var(--color-text-muted);
}

@keyframes legal-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes legal-in {
  from { opacity: 0; transform: scale(0.98); }
  to { opacity: 1; transform: scale(1); }
}
@keyframes legal-sheet-in {
  from { opacity: 0.6; transform: translateY(24px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (max-width: 640px) {
  .modal-overlay {
    align-items: flex-end;
    padding: 0;
  }
  .modal {
    max-width: none;
    max-height: 90vh;
    max-height: 90dvh;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    border-bottom: none;
    animation: legal-sheet-in 200ms cubic-bezier(0.4, 0, 0.2, 1);
  }
  .modal-header {
    padding: var(--space-4) var(--space-4) var(--space-3);
  }
  .modal-body {
    padding: var(--space-3) var(--space-4) var(--space-4);
  }
  .modal-footer {
    padding: var(--space-3) var(--space-4) calc(var(--space-3) + env(safe-area-inset-bottom, 0px));
  }
}

@media (prefers-reduced-motion: reduce) {
  .modal-overlay,
  .modal {
    animation: none;
  }
}
</style>
