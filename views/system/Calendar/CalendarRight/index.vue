<template>
    <div class="calendarRight">
        <div class="tips">
            <span
                >{{ $t('CalendarRight.index.810845-0') }}</span
            >
            <j-permission-button
                type="text"
                has-permission="system/Calendar:delete"
                :disabled="rapidChecked"
                :popConfirm="{
                    placement: 'bottomRight',
                    title: $t('CalendarRight.index.810845-1'),
                    onConfirm: clearEvent,
                }"
            >
                <template #icon
                    ><AIcon
                        type="ClearOutlined"
                        style="font-size: var(--fs-16)" /></template
                >{{ $t('CalendarRight.index.810845-2') }}</j-permission-button
            >
        </div>
        <FullCalendar
            ref="Calendar"
            :selectable="rapidChecked"
            @resetRapid="resetRapid"
            @selectDate="selectDate"
        />
        <div class="rapidAction">
            <div class="rapidSwitch">
                <a-tooltip>
                    <template #title
                        >{{ $t('CalendarRight.index.810845-3') }}</template
                    >
                    <AIcon type="QuestionCircleOutlined"></AIcon>
                </a-tooltip>
                {{ $t('CalendarRight.index.810845-4') }}<a-switch v-model:checked="rapidChecked" />
            </div>
            <div class="rapidActionControl" v-if="rapidChecked">
                <a-space>
                    <j-ellipsis>
                        {{ $t('CalendarRight.index.810845-5') }}
                    </j-ellipsis>
                    <a-input
                        style="width: 18.75rem"
                        v-model:value="selectedDate"
                        :disabled="true"
                    ></a-input>
                </a-space>
                <a-space>
                    <j-ellipsis>
                        {{ $t('CalendarRight.index.810845-6') }}
                    </j-ellipsis>
                    <a-input-number
                        style="width: 6.25rem"
                        v-model:value="effectDays"
                        :min="effectMin"
                        :max="999"
                        :precision="0"
                        :controls="false"
                    ></a-input-number>
                    <j-ellipsis>
                        {{ $t('CalendarRight.index.810845-7') }}
                    </j-ellipsis>
                </a-space>
                <div>
                    <a-button type="text" @click="reselect">{{ $t('CalendarRight.index.810845-8') }}</a-button>
                    <a-button type="link" :disabled="!effectDays" @click="rapid">{{ $t('CalendarRight.index.810845-9') }}</a-button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { inject, type Ref } from 'vue';
import FullCalendar from '../FullCalendar/index.vue';
import { clearAll } from '@authentication-manager-ui/api/system/calendar';
import { onlyMessage } from '@jetlinks-web-core/utils';
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'CalendarRight' })

const { t: $t } = useI18n();
const Calendar = ref<InstanceType<typeof FullCalendar>>();
const rapidChecked = ref(false);
const rapidOn = inject<Ref<boolean>>('rapidOn', ref(false));
const selectedDate = ref();
const effectDays = ref();
const effectMin = ref();
const selectDate = (data: { start: string; end: string; days: number }) => {
    selectedDate.value = data?.start + '~' + data?.end;
    effectDays.value = data?.days;
    effectMin.value = data?.days;
};
const reselect = () => {
    Calendar.value?.reselection();
    selectedDate.value = '';
    effectDays.value = undefined;
    effectMin.value = undefined;
};
const resetRapid = () => {
    reselect();
    rapidChecked.value = false;
};
const rapid = () => {
    if (effectDays.value) Calendar.value?.rapidAction(effectDays.value);
};
const clearEvent = async () => {
    const res = await clearAll();
    if (res.success) {
        onlyMessage($t('CalendarRight.index.810845-10'));
        Calendar.value?.refresh();
    }
};
watch(
    () => rapidChecked.value,
    () => {
        rapidOn.value = rapidChecked.value;
    },
    {
        immediate: true,
    },
);
</script>
<style scoped lang="less">
.calendarRight {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: auto;
    overscroll-behavior: contain;

    .tips {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        margin-bottom: var(--space-3);
        color: var(--text-color-secondary);
        font-size: var(--fs-13);
    }
    .rapidAction {
        width: 100%;
        flex: none;
        margin-top: var(--space-3);
        padding-top: var(--space-3);
        border-top: 1px solid var(--line);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        overflow: auto;
        overscroll-behavior: contain;
        .rapidSwitch {
            display: inline-flex;
            align-items: center;
            gap: var(--space-2);
            color: var(--text-color-secondary);
            font-size: var(--fs-13);
            padding: var(--space-1) 0;
        }
        .rapidActionControl {
            display: flex;
            flex: 1;
            border-radius: var(--r-4);
            background-color: var(--shell-accent-sky-bg);
            padding: 0.625rem;
            justify-content: space-around;
            gap: 1.25rem;
            overflow: auto;
            overscroll-behavior: contain;
            white-space: nowrap;
        }
    }
}
</style>
