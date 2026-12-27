let bindingRecords = new WeakMap();
export function setBindingRecord(binding, record) {
    bindingRecords.set(binding, record);
}
export function getBindingRecord(binding) {
    return bindingRecords.get(binding);
}
export async function invokeBindingHandler(binding, input, context) {
    const record = bindingRecords.get(binding);
    if (record === undefined) {
        throw new TypeError('binding was not created by bindCapability');
    }
    return await record.handler(input, context);
}
