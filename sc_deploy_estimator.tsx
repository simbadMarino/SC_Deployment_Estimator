import { TronWeb } from 'tronweb';
import CONTRACT_BYTECODE from './bytecode/bytecode.json';
import CONTRACT_ABI from './abi/abi.json';
import { AbiCoder } from 'ethers';
import axios from 'axios';
const fullNode = process.env.FULL_NODE_NILE || 'https://nile.trongrid.io';
const privateKey = process.env.PRIVATE_KEY_NILE;

const network = 'Nile' // OR 'Mainnet';
const tronWeb = new TronWeb({
  fullHost: fullNode,
  privateKey: privateKey
});
const ownerAddress = tronWeb.address.fromPrivateKey(privateKey || '');
console.log(ownerAddress);
interface Input {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value: any;
}

type NetworkType = 'Mainnet' | 'Nile';

const networkEndpoints: { [key in NetworkType]: string } = {
  Mainnet: 'https://api.trongrid.io/wallet/triggerconstantcontract',
  Nile: 'https://nile.trongrid.io/wallet/triggerconstantcontract',
};

type EstimationResult = {
  result: {
    result: boolean;
  };
  energy_used: number;
  constant_result: string[];
  transaction: {
    ret: Array<Record<string, never>>;
    visible: boolean;
    txID: string;
    contract_address: string;
    raw_data: {
      contract: Array<{
        parameter: {
          value: {
            owner_address: string;
            new_contract: {
              bytecode: string;
              consume_user_resource_percent: number;
              origin_address: string;
              origin_energy_limit: number;
            };
          };
          type_url: string;
        };
        type: string;
      }>;
      ref_block_bytes: string;
      ref_block_hash: string;
      expiration: number;
      timestamp: number;
    };
    raw_data_hex: string;
  };
};

interface ContractDeploymentEnergyCalculatorProps {
  bytecode: string;
  contractAbi: string;
}
const formatValueForEncoding = (type: string, value: string) => {
  if (type === 'bool') {
    const lowerValue = value.toLowerCase();
    return lowerValue === 'true' || lowerValue === '1';
  }

  if (type.startsWith('bytes') && !value.startsWith('0x')) {
    return '0x' + value;
  }

  if (type === 'address') {
    return tronWeb.address.toHex(value).replace(/^(41)/, '0x');
  }

  return value;
};

function encodeParams(inputs: Input[]): string {

  if (inputs.length === 0) return '';

  const abiCoder = new AbiCoder();
  const types: string[] = [];
  const values: unknown[] = [];

  try {
    for (const input of inputs) {
      const { type, value } = input;

      if (!type || !value) {
        throw new Error('Both type and value must be provided for all parameters');
      }

      // Format the value appropriately for the type
      const formattedValue = formatValueForEncoding(type, value);

      types.push(type);
      values.push(formattedValue);
    }

    return abiCoder.encode(types, values).replace(/^(0x)/, '');
  } catch (ex) {
    const errorMessage = ex instanceof Error ? ex.message : 'Unknown error during parameter encoding';
    console.error('Error encoding parameters:', errorMessage);
    throw new Error(errorMessage);
  }
}



const handleSubmit = async () => {
  const abi = CONTRACT_ABI.abi;
  var parameters;
  let finalBytecode = CONTRACT_BYTECODE.object;
  try {

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const constructor = abi.find((item: any) => item.type === 'constructor');
    if (constructor && constructor.inputs) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      parameters = constructor.inputs.map((input: any) => ({ type: input.type, value: input.name }));
    } else {
      parameters = [];
    }
  } catch (e) {
    console.error('ABI parsing error:', e);
    parameters = [];
  }

  //console.log('Parameters before submission:', parameters);

  try {
    //use parameters from state
    const encodedParameters = encodeParams(parameters);
    // Combine bytecode with encoded constructor parameters if they exist

    if (encodedParameters) {
      finalBytecode = finalBytecode + encodedParameters;
    }

    console.log('Submitting form...', {
      ownerAddress,
      fullNode,
      bytecode: finalBytecode,
      parameters,
      encodedParameters,
    });


    const response = await axios.post<EstimationResult>(
      networkEndpoints[network],
      {
        owner_address: ownerAddress,
        contract_address: null,
        function_selector: null,
        parameter: '',
        fee_limit: 1000000000,
        call_value: 0,
        data: finalBytecode,
        visible: true,
      }
    );

    //console.log('Response:', response.data);

    if (response.data.result?.result === false || response.data.energy_used === 0) {
      throw new Error('Contract deployment estimation failed. Please check your parameters.');
    }

    let resultfromQuery = response.data;
    console.log("Contract Energy estimation: " + resultfromQuery.energy_used);
  } catch (err) {
    console.error('Error details:', err);

  }

}

handleSubmit();
