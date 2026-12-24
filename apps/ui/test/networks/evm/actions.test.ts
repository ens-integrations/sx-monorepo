import { defaultAbiCoder } from '@ethersproject/abi';
import { Web3Provider } from '@ethersproject/providers';
import { describe, expect, it, vi } from 'vitest';
import { getReadWriteNetwork } from '@/networks';
import { Space } from '@/types';

const ACCOUNT = '0x556B14CbdA79A36dC33FcD461a04A5BCb5dC2A70';
const CONTRACT = '0x469788fE6E9E9681C6ebF3bF78e7Fd26Fc015446';
// resolves to 0x1111… when read from the ENSv1 registry
const ENS_NAME = 'ur.integration-tests.eth';
const ENS_ADDRESS = '0x2222222222222222222222222222222222222222';

function createWallet() {
  const request = vi.fn(async ({ method }: { method: string }) => {
    if (method === 'eth_chainId') return '0x1';
    if (method === 'eth_accounts') return [ACCOUNT];
    if (method === 'eth_estimateGas') return '0x5208';
    if (method === 'eth_blockNumber') return '0x1';
    if (method === 'eth_getCode') return '0x';
    // stops the flow once the transaction reached the wallet
    if (method === 'eth_sendTransaction') throw new Error('rejected');

    throw new Error(`Unexpected call ${method}`);
  });

  return { request, web3: new Web3Provider({ request }) };
}

function getSentTransaction(
  request: ReturnType<typeof createWallet>['request']
) {
  const call: any = request.mock.calls.find(
    ([{ method }]) => method === 'eth_sendTransaction'
  );

  return call?.[0].params[0];
}

describe('EVM actions', () => {
  const { actions } = getReadWriteNetwork('eth');
  const space = { id: CONTRACT } as Space;

  it.each([
    ['ENS name', ENS_NAME, ENS_ADDRESS],
    ['address', ACCOUNT, ACCOUNT]
  ])(
    'should delegate to an %s',
    async (_, delegatee, expected) => {
      const { request, web3 } = createWallet();

      await expect(
        actions.delegate(
          web3,
          space,
          'eth',
          'governor-subgraph',
          [delegatee],
          CONTRACT
        )
      ).rejects.toThrow('rejected');

      const { to, data } = getSentTransaction(request);
      expect(to).toBe(CONTRACT.toLowerCase());
      expect(
        defaultAbiCoder.decode(['address'], `0x${data.slice(10)}`)[0]
      ).toBe(expected);
    },
    20000
  );

  it('should transfer ownership to an ENS name', async () => {
    const { request, web3 } = createWallet();

    await expect(
      actions.transferOwnership(web3, 'injected', space, ENS_NAME)
    ).rejects.toThrow('rejected');

    const { data } = getSentTransaction(request);
    expect(defaultAbiCoder.decode(['address'], `0x${data.slice(10)}`)[0]).toBe(
      ENS_ADDRESS
    );
  }, 20000);
});
